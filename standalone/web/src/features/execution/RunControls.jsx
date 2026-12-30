import { newId } from '../../domain/graph/actions.js'
import { ReviewActions, BriefResults } from '../review103/Brief.jsx'
import { reviewBrief } from '../review103/brief.js'
import { fromRun } from '../review103/result.js'
import { issueLabel } from '../../domain/dataflow/wires.js'
import { useActivity, beginActivity, readActivity } from '../../shared/activity.js'
import { canvasKey } from '../../shared/continuity.js'
import { completedSteps, readableCalls, executionMarks } from '../../shared/dataflow/progress.js'
import { RunProgress } from '../../shared/dataflow/Progress.jsx'
import { RecordedResults } from '../../shared/dataflow/RecordedExchange.jsx'
import { ReviewButton } from '../../shared/dataflow/Inspector.jsx'
import { selectLink, selectedJob } from '../../domain/dataflow/view.js'
import { describeTransfer } from '../../domain/dataflow/describe.js'
import { wholePick, restoreWhole } from '../../domain/execution/procedureRun.js'
import { usePrepared99, Field99, Transfer99 } from '../../shared/Inputs99.jsx'
import { scopedInput, hasInputValue } from '../../domain/execution/scope.js'
import { JobInput } from './RunInputs.jsx'
import { editInput, optionValue } from '../../domain/graph/actions.js'
import { runSelection, resumePacket } from './session.js'
import { useConfirmation } from '../../shared/Confirmation'
import { createPortal } from 'react-dom'
import { RunTarget, AssignedValue } from '../../shared/RunTarget.jsx'
import { PanelHeading, RunSteps, GroupTitle } from '../../shared/PanelSections.jsx'
import { useState, useRef, useMemo, useEffect, useLayoutEffect } from 'react'
import {
  Check,
  ChevronRight,
  ChevronDown,
  GitBranch,
  History,
  Link2,
  LoaderCircle,
  Play,
  CircleAlert,
  ClipboardCheck,
  RotateCcw,
  Info,
  CornerDownRight,
  CheckCircle2,
} from 'lucide-react'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import { FileField } from '../../shared/FileField.jsx'
import { fileReceiver } from '../../shared/files.js'
import {
  callsForRun,
  canJoin,
  pendingDecisions,
  emptyLabel,
  stageForJob,
  openPlan,
  pickKey,
  planScope,
  priorValue,
  scopeLabel,
  preparedValues,
  validateScope,
} from '../../domain/execution/scope.js'
import { verdictName } from '../../domain/graph/impact.js'
import { unverified } from '../../domain/outcomes.js'

export function useGraphRun({ proc, base, active, pick, reenter, resetFocus, reviewNotes }) {
  const ask = useConfirmation()
  const { bridge, route, refresh, back, launch, resume: resumeWork, data } = useWork()
  const editing = !!base.saveDraft
  const draftSession = useRef(null)
  const [live, replaceLive] = useState(base.live?.status === 'open' ? base.live : null)
  const [issue, warn] = useState('')
  const plan = base.p
  const inputs99 = usePrepared99(proc, plan, base.supported)
  const [target, setTarget] = useState(null)
  const [packet, put] = useState(null)
  const [io, see] = useState(() => {
    if (editing) return null
    const saved = readActivity(canvasKey(proc.id, proc.version))?.io
    return saved &&
      !live &&
      !route.reader &&
      !route.resume84 &&
      !route.detail &&
      plan.byId.get(saved.job)?.calls.some((c) => JSON.stringify([saved.job, c.l.id]) === saved.id)
      ? saved
      : null
  })
  const [history, showHistory] = useState(null)
  const [motionLocal, animate] = useState(null)
  const sending = useActivity(bridge, proc.id)
  const motion = motionLocal || (sending?.version === proc.version ? sending.frame : null)
  const [panelWidth, resizePanel] = useState(null)
  const returnIO = useRef(null)
  const watchRun = useRef(false)
  const readingEarlier = useRef(false)
  readingEarlier.current = !!route.reader
  const followProgress = useRef(true)
  const [runPosition, bumpPosition] = useState(0)
  const playbackPulse = useRef(null)
  const recentPress = useRef(null)
  // A fast response can replace the Start control with a human decision
  // directly under the pointer. One double-click must never submit both.
  function guardRunClick(event) {
    const button = event.target.closest('.unitFoot84 button')
    const previous = recentPress.current
    if (!button || !event.detail) {
      recentPress.current = null
      return
    }
    const { clientX: x, clientY: y, timeStamp: at } = event
    if (
      previous &&
      previous.button !== button &&
      at - previous.at < 500 &&
      Math.hypot(x - previous.x, y - previous.y) <= 7
    ) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    recentPress.current = button.closest('.buttons84') ? { button, x, y, at } : null
  }
  function returnToRun() {
    see(null)
    watchRun.current = false
    followProgress.current = true
    bumpPosition((n) => n + 1)
    requestAnimationFrame(() => {
      const panel = document.querySelector('.book92 .execution85')
      const heading = panel?.querySelector('.decide84 b[tabindex],.nowTitle93,.unitHeading84')
      heading?.focus({ preventScroll: true })
      if (panel?.getClientRects().length && window.innerWidth <= 760)
        panel.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    })
  }
  function inspectData(e, selected) {
    if (busy && !readableCalls(completed, selected)) return
    if (!io) watchRun.current = busy
    if (e?.currentTarget && !e.currentTarget.closest('.ioPanel90')) returnIO.current = e.currentTarget
    // The top-level Edit action reads the current job from the route.
    const job = proc.byId.get(selected?.job)
    if (!busy && !target && job && route.job !== job.id) pick(job, false, false)
    // Hold the selected job even in the all-API view, where no specific API is selected.
    const next = selected || {}
    see(
      busy && !next.job && !next.id
        ? { ...next, heldJob: io?.heldJob || io?.job || motion?.call.key }
        : next,
    )
  }
  function inspectLink(e, from, to, link) {
    const selected = selectLink(ioCalls, from, to, link)
    if (busy && (!selected || !readableCalls(completed, selected))) return
    if (!selected) return inspectData(e, { job: to })
    const back = io?.link ? io.back : io || { job: to }
    inspectData(e, { ...selected, back })
  }
  function hideInspection() {
    see(null)
    watchRun.current = false
    followProgress.current = true
    const trigger = returnIO.current
    requestAnimationFrame(() => {
      const visible = trigger?.isConnected && trigger.getClientRects().length
      const focus = visible ? trigger : document.querySelector('.quickGraph84 .ioOpen90')
      focus?.focus({ preventScroll: true })
    })
  }
  const [ownRequest, setBusy] = useState(false)
  const busy = ownRequest || !!sending
  const [revision, bump] = useState(0)
  const from = useRef(null)
  const canOpen = useRef(true)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const last = useRef(null)
  const decisionDrafts = useRef(new Map())
  function close() {
    if (busy) return
    draftSession.current = null
    warn('')
    see(null)
    setTarget(null)
    put(null)
    if (from.current?.isConnected) from.current.focus({ preventScroll: true })
  }
  function open(next, event, { force = false, run = live, automatic = false } = {}) {
    if (busy || !canOpen.current || (!plan.byId.has(next?.key) && next !== run?.unit84)) return
    try {
      if (next !== run?.unit84 && !base.supported)
        throw Error('승인 또는 실행 순서를 확인해야 합니다. 전체 수행에서 확인하세요.')
      if (next !== run?.unit84) planScope(plan, next, run && canJoin(plan, next, run) ? run : null)
      warn('')
    } catch (e) {
      // A retired or restricted API must not strand the existing run.
      // The original run controls need no executable graph to record a cancellation.
      if (next.kind === 'all' && active && !active.unit84 && run?.id === active.id) {
        // Back from the legacy runner must land on the graph, even if an API
        // is still restricted. Only a deliberate selection can leave the page.
        if (!automatic) resumeWork(active)
        return
      }
      warn(e.message)
      return
    }
    followProgress.current = true
    recentPress.current = null
    see(null)
    showHistory(null)
    if (!force && target && pickKey(target) === pickKey(next)) {
      if (route.reader || route.detail) pick(proc.byId.get(next.entry || next.key), false, false)
      resetFocus()
      document.querySelector('.unitPanel84 .unitHeading84')?.focus({ preventScroll: true })
      return
    }
    if (event?.currentTarget) from.current = event.currentTarget
    if (next.kind === 'all') {
      resetFocus()
      const resumeRun =
        run?.path && !run.unit84 && run.version === proc.version ? restoreWhole(plan, run) : null
      setTarget(wholePick(plan))
      put(resumeRun && { ...resumeRun, restored: true })
      bump((n) => n + 1)
      pick(proc.byId.get(resumeRun?.run.path.current || next.key), false, false)
      return
    }
    const resume =
      run?.unit84 &&
      next.kind === run.unit84.kind &&
      (next === run.unit84 ||
        (run.version === proc.version &&
          (next.kind === 'stage'
            ? stageForJob(plan, next.key).key === run.unit84.stage
            : next.key === run.unit84.key &&
              (next.kind !== 'api' || next.connectionId === run.unit84.connectionId))))
    if (resume) next = run.unit84
    resetFocus()
    setTarget(next)
    put(resume ? { ...resumePacket(run), restored: true } : null)
    bump((n) => n + 1)
    const selected = proc.byId.get((resume && run.path.current) || next.entry || next.key)
    if (selected && (!resume || run.version === proc.version)) pick(selected, false, false)
  }
  function openWhole(event, run = live, automatic = false) {
    if (busy) return
    // A pre-graph run or a historical publication retains its original
    // approval and recovery surface. Never join it to a different graph.
    if (
      !run?.unit84 &&
      (!base.supported ||
        !plan.steps.length ||
        (active && (!run?.path || run.version !== proc.version || run.id !== active.id)))
    ) {
      if (automatic) return
      if (active) resumeWork(active)
      else launch({ kind: 'work', workflowId: proc.id, systemId: proc.system_id, version: proc.version })
      return
    }
    open(run?.unit84 || wholePick(plan), event, {
      run,
      automatic,
      force:
        (!!run &&
          (packet?.run?.id !== run.id ||
            packet.run.revision !== run.revision ||
            packet.run.can_write !== run.can_write)) ||
        (!!packet && packet.run.status !== 'open'),
    })
  }
  useEffect(() => {
    if (editing || reenter?.id !== proc.id) return
    if (reenter.start) openWhole({ currentTarget: document.querySelector('.prepareProcedure') })
    if (reenter.following && busy) {
      resetFocus()
      returnToRun()
    }
  }, [reenter])
  // A selection is one read of the existing run. Refreshing the list must
  // never seize focus from a user inspecting an earlier step.
  const [initialRun] = useState(() =>
    !editing &&
    !route.reader &&
    !route.detail &&
    active?.published &&
    (active.unit84 || (proc.graph_execution && base.supported && live?.path)) &&
    (!route.job || route.job === active.current_job || route.job === active.unit84?.entry)
      ? { runId: active.id, automatic: true }
      : null,
  )
  const request = reenter?.id === proc.id ? reenter : route.resume84 || initialRun
  const opened = useRef(null)
  const initialSnapshot = useRef(base.live)
  useEffect(() => {
    const first = initialSnapshot.current
    initialSnapshot.current = null
    if (editing || busy) return
    // Another operator can close this run between a list refresh and a click.
    // Never leave the old confirmation form attached to a different run.
    if (packet?.run.status === 'open' && packet.run.id !== active?.id) close()
    if (!active) {
      if (request?.following) opened.current = request
      replaceLive(null)
      return
    }
    const wantsRun =
      request &&
      opened.current !== request &&
      (request === active.id || request.runId === active.id || (request.following && !request.runId))
    const ctrl = new AbortController()
    // loadPublication already fetched the authorized snapshot on initial entry.
    // On a fresh click in the same book, recheck the pinned run and permissions.
    const read =
      first?.id === active.id &&
      first.updated_at === active.updated_at &&
      first.can_write === active.can_write
        ? Promise.resolve({ run: first })
        : bridge.inspect('state', { run_id: active.id }, ctrl.signal)
    read
      .then(({ run }) => {
        if (ctrl.signal.aborted || run.id !== active.id || run.workflow_id !== proc.id) return
        if (run.status !== 'open') {
          replaceLive(null)
          if (wantsRun) {
            close()
            warn('이미 종료된 회차입니다. 실행 기록에서 결과를 확인하세요.')
            refresh(true)
          }
          return
        }
        replaceLive(run)
        if (!wantsRun) return
        opened.current = request
        openWhole(undefined, run, request.automatic)
        returnToRun()
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) warn(e.message)
      })
    return () => ctrl.abort()
  }, [active?.id, active?.updated_at, active?.can_write, proc.id, request, busy])
  function resetPacket() {
    draftSession.current = null
    put(null)
  }
  const showCurrent = () => openWhole()
  async function send(command) {
    if (!canOpen.current || busy) return
    const pendingActivity = beginActivity(bridge, proc, editing)
    canOpen.current = false
    followProgress.current = true
    setBusy(true)
    // This observer is called before a job is dispatched. Its snapshot contains
    // only earlier, settled calls. The dispatcher never waits for an effect.
    let lastFrame = packet?.run
    function publishFrame(run) {
      try {
        const now = performance.now()
        const from = lastFrame?.id === run.id ? lastFrame.path.receipts.length : 0
        playbackPulse.current = {
          run,
          from,
          at: now,
          fast: now - (playbackPulse.current?.at ?? -Infinity) < 310,
          hidden: document.hidden,
          cancel: !!command.cancel,
        }
      } catch {
        playbackPulse.current = null
      }
      lastFrame = run
    }
    try {
      if (editing && !command.run_id) {
        const saved = await base.saveDraft()
        if (!alive.current || !saved?.id || !saved.draft_hash) throw Error('먼저 초안을 저장하세요.')
        const window = newId('editor')
        bridge.memory.tryWindow = window
        draftSession.current = { id: saved.id, revision: saved.revision, hash: saved.draft_hash, window }
      }
      const editor = draftSession.current
      if (editing && !editor) throw Error('초안을 다시 열어 실행하세요.')
      const result = await runSelection(
        bridge,
        editing ? { ...base, editor, revision: editor.revision } : base,
        {
          action: 'scope84',
          workflow_id: editing ? editor.id : proc.id,
          version: proc.version,
          ...command,
        },
        (progress) => {
          const frame = { ...progress, apiCount: plan.byId.get(progress.call.key)?.calls.length || 1 }
          pendingActivity.frame(frame)
          if (alive.current) {
            publishFrame(progress.run)
            animate(frame)
          }
        },
        ask,
      )
      if (!result.trial) {
        if (alive.current) replaceLive(result.run.status === 'open' ? result.run : null)
        await refresh(true)
      }
      if (alive.current) {
        publishFrame(result.run)
        put(
          command.action === 'finish84'
            ? { ...packet, run: result.run, waiting: false, full: false, finishedWhole: true }
            : result,
        )
        const r = result.run
        if (result.whole && !readingEarlier.current) {
          const selected = r.path.current || r.path.receipts.at(-1)?.job_id
          if (selected) pick(proc.byId.get(selected), false, false)
        }
        if (!result.trial && r.status === 'completed' && r.version === proc.version) last.current = result
      }
      return result
    } catch (e) {
      // A timed-out request may already have been committed. Refresh the
      // ledger before offering another action, never automatically replay it.
      if (!editing) await refresh(true).catch(() => {})
      throw e
    } finally {
      pendingActivity.end()
      canOpen.current = true
      if (alive.current) {
        animate(null)
        setBusy(false)
      }
    }
  }
  const previous = data.history.find(
    (r) =>
      r.workflow_id === proc.id && r.version === proc.version && r.status === 'completed' && !r.unit84,
  )
  const source = !editing && !live && !target && !packet && proc.graph_execution && previous
  async function toggleHistory() {
    if (!source || busy || !canOpen.current) return
    if (history) {
      showHistory(null)
      return
    }
    canOpen.current = false
    setBusy(true)
    warn('')
    try {
      if (!previous) return
      const { run } = await bridge.inspect('state', { run_id: previous.id })
      if (
        !run?.path ||
        run.unit84 ||
        run.trial ||
        run.workflow_id !== proc.id ||
        run.version !== proc.version ||
        run.status !== 'completed' ||
        run.id !== previous.id
      )
        throw Error('같은 게시 판의 완료된 실행 기록을 확인하세요.')
      const result = { ...restoreWhole(plan, run), waiting: false, inputKey: '', history91: true }
      if (alive.current) showHistory(result)
    } catch (e) {
      if (alive.current) warn(e.message)
    } finally {
      canOpen.current = true
      if (alive.current) setBusy(false)
    }
  }
  const display = useMemo(() => {
    const view = motion || packet
    if (view) return view.run.version === proc.version ? view : null
    if (source && history && history.run.id === previous.id) return history
    if (target || !live?.path || live.version !== proc.version || !base.supported) return null
    if (live.unit84) return resumePacket(live)
    // Reading the graph must still work if access to a linked API has changed.
    try {
      return restoreWhole(plan, live)
    } catch {
      return null
    }
  }, [motion, packet, target, live, proc.version, base.supported, plan, source, previous, history])
  const calls = useMemo(() => callsForRun(display?.run), [display?.run])
  const ioCalls = useMemo(
    () => describeTransfer(plan, calls, display, motion),
    [plan, calls, display, motion],
  )
  const completed = useMemo(() => completedSteps(ioCalls), [ioCalls])
  const marks = useMemo(() => executionMarks(display, motion), [display, motion])
  return {
    ...inputs99,
    completed,
    followProgress,
    runPosition,
    returnToRun,
    playbackPulse,
    watchRun: watchRun.current,
    guardRunClick,
    p: plan,
    historyAction: source ? '최근 결과' : null,
    toggleHistory,
    version: proc.version,
    io,
    inspectData,
    inspectLink,
    ioJob: selectedJob(io, ioCalls) || io?.heldJob,
    reviewDetails(step) {
      const brief = reviewBrief(plan, step.key, { run: display.run })
      return (
        brief && (
          <>
            {step.node.instructions && <p>{step.node.instructions}</p>}
            <BriefResults
              brief={brief}
              inspect={(e, v) => inspectData(e, { job: v.job, id: v.id, field: v.ref?.field })}
            />
          </>
        )
      )
    },
    reviewFor: (key, ref) => fromRun(plan, key, display?.run, false, ref),
    panelWidth,
    resizePanel,
    hideInspection,
    ioCalls,
    display,
    motion,
    resetPacket,
    editing,
    openWhole,
    back,
    source89: route.source89?.proc === proc.id ? route.source89 : null,
    base,
    issue,
    warn,
    ops: base.ops,
    target: target || (!editing && !motion?.trial && motion?.unit) || null,
    packet,
    put,
    open,
    close,
    send,
    busy,
    revision,
    calls,
    marks,
    live,
    showCurrent,
    last,
    decisionDrafts: reviewNotes || decisionDrafts,
    activeKey:
      packet?.run.unit84 && packet.run.version !== proc.version
        ? null
        : motion?.call.key ||
          (packet?.run.status === 'open' && packet.run.path?.current
            ? packet.run.path.current
            : target?.kind === 'all'
              ? packet?.run.path.receipts.at(-1)?.job_id || target.key
              : target?.entry || target?.key),
  }
}

export function RunParameters({ plan, pick, values, update, selectEntry, last, blocked, readOnly }) {
  const showEntry = pick.kind === 'stage' && plan.entries.length > 1 && selectEntry
  const items = plan.calls
  return (
    <>
      {showEntry && (
        <label className="field84 entry84">
          <b>시작 작업</b>
          <span className="select">
            <select
              value={plan.unit.entry}
              disabled={blocked}
              aria-label="단계 시작 작업"
              onChange={(e) => selectEntry(e.target.value)}
            >
              {plan.entries.map((j) => (
                <option key={j.key} value={j.key}>
                  {j.no} {j.title}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </span>
        </label>
      )}
      {!!plan.fields.length && (
        <section className="paramList84">
          {plan.fields.length > 1 && <GroupTitle meta={plan.fields.length + '개'}>입력값</GroupTitle>}
          {plan.fields.map((f) => {
            const v = values[f.id],
              change = (value) => update(f.id, value)
            const latest = priorValue(f, last)
            if (
              !readOnly &&
              !scopedInput(f) &&
              !f.columns &&
              (f.type === 'files' || !f.sourceTitle || !latest)
            )
              return (
                <div className="field99" key={f.id}>
                  <Field99
                    field={f}
                    value={v}
                    onChange={change}
                    disabled={blocked}
                    receiver={f.forCall}
                  />
                  {f.sourceTitle && (
                    <small className="origin84">
                      이번 실행에 직접 입력 · 전체 실행 시 {f.sourceTitle}에서 받아요.
                    </small>
                  )}
                </div>
              )
            return (
              <div className="field84" key={f.id}>
                <span className="line84">
                  <b>{f.name}</b>
                  {f.required && <small>필수</small>}
                </span>
                {scopedInput(f) && f.type !== 'files' && !readOnly ? (
                  <span className="origin84">이 작업을 시작한 뒤 입력합니다.</span>
                ) : f.type === 'files' ? (
                  <span className="origin84">
                    {readOnly
                      ? '해당 작업에서 첨부 내역을 확인하세요.'
                      : '이 작업을 시작한 뒤 파일을 첨부하고 전송 여부를 결정합니다.'}
                  </span>
                ) : readOnly ? (
                  <strong className="fixed84">{emptyLabel(v)}</strong>
                ) : f.columns ? (
                  <FileField inlineGrid field={f} value={v} change={change} tablePreview={() => {}} />
                ) : (
                  <ParamValue p={f} value={v} label={f.name} onChange={change} />
                )}
                {f.sourceTitle && !f.columns && (
                  <span className="origin84">
                    <Link2 size={14} aria-hidden="true" />
                    <span>
                      전체 수행 시 <b>{f.sourceTitle}</b>에서 {f.shared ? '입력한' : '받은'} 값
                    </span>
                  </span>
                )}
                {!readOnly && latest && JSON.stringify(latest.value) !== JSON.stringify(v) && (
                  <button
                    type="button"
                    className="subtle84"
                    onClick={() => change(structuredClone(latest.value))}
                  >
                    <RotateCcw size={13} />
                    {latest.label}
                  </button>
                )}
              </div>
            )
          })}
        </section>
      )}
      {!!plan.constants.length && (
        <section className="paramList84">
          <div className="line84">
            <b>고정 입력</b>
            <small>절차에 지정</small>
          </div>
          {plan.constants.map((f, i) => (
            <div className="line84 defined84" key={i}>
              <span>{f.name}</span>
              <strong>{emptyLabel(f.value)}</strong>
            </div>
          ))}
        </section>
      )}
      {plan.unit.kind === 'api' && !!plan.transfers.length && (
        <div className="paramList84">
          <div className="line84">
            <b>이어서 사용하는 값</b>
          </div>
          {plan.transfers.map((t, i) => (
            <div key={i} className="line84">
              <span>
                {t.from} · {t.label}
              </span>
              <b>{emptyLabel(t.value)}</b>
            </div>
          ))}
        </div>
      )}
      {!plan.fields.length && !plan.constants.length && !plan.transfers.length && items.length > 0 && (
        <p className="neutral84">추가 입력 없이 조회할 수 있습니다.</p>
      )}
      {pick.kind !== 'all' && <RunSteps plan={plan} />}
    </>
  )
}
function RunReceipt({ packet, plan, unit }) {
  const { run: r, unit: u, trial, waiting, full } = packet
  const related = callsForRun(r).filter(
    (c) => u.keys.includes(c.key) && (u.kind !== 'api' || c.id === u.connectionId),
  )
  const rows =
    full || packet.finishedWhole
      ? related.filter((c) => plan.calls.some((v) => v.key === c.key && v.l.id === c.id))
      : related
  const previous = related.filter((c) => !rows.includes(c))
  const calls = rows.reduce((n, c) => n + c.requests.length, 0)
  const trail = r.path.receipts.filter((e) => u.keys.includes(e.job_id))
  const tail = trail.at(-1)
  const nextKey = full ? r.path.current : tail?.outside84
  const next = r.definition.nodes[nextKey]
  const incomplete = r.outcome.state === 'incomplete'
  const pending = packet.paused || !!packet.files?.length
  const warning = packet.paused || incomplete || rows.some((c) => issueLabel(c.status))
  const cancelled = r.status === 'cancelled'
  const status = cancelled
    ? '수행 취소'
    : packet.paused
      ? '진행 상태 확인 필요'
      : packet.files?.length
        ? packet.files.every((f) => f.type === 'files')
          ? '파일 첨부 대기'
          : '입력 대기'
        : waiting
          ? '담당자 확인 대기'
          : incomplete
            ? r.outcome.label
            : full && !trial
              ? '선택 범위 실행 완료'
              : r.outcome.state === 'recovered'
                ? '대체 확인 완료'
                : trial
                  ? '초안 실행 완료'
                  : '수행 완료'
  return (
    <>
      <div
        role="status"
        aria-live="polite"
        className={
          'banner84 ' +
          (waiting ? 'needs84' : cancelled || warning ? 'warn84' : trial ? 'test84' : 'savedRun84')
        }
      >
        <div className="line84">
          <b>
            {waiting ? (
              <ClipboardCheck size={17} />
            ) : warning ? (
              <CircleAlert size={17} />
            ) : (
              <CheckCircle2 size={17} />
            )}
            {status}
          </b>
          <span>
            {trial
              ? '팀 기록에 남지 않음'
              : full
                ? '진행 중인 회차'
                : waiting || pending
                  ? '실제 수행 중'
                  : '실행 기록에 저장'}
          </span>
        </div>
        <small>
          {scopeLabel[u.kind]} {full || packet.finishedWhole ? (trial ? '초안 실행' : '수행') : '단독'} ·{' '}
          {u.kind !== 'api' &&
            '작업 ' +
              new Set([...trail.map((t) => t.job_id), ...(waiting ? [r.path.current] : [])]).size +
              '개 · '}
          API 호출 {calls}회
        </small>
        {r.outcome.reason && (
          <p>
            {r.outcome.reason}
            {r.outcome.recovered && ' · ' + r.outcome.recovered}
          </p>
        )}
      </div>
      <Transfer99 calls={rows} />
      {previous.length > 0 && (
        <details className="fold84" open={waiting}>
          <summary>이미 실행한 API {previous.length}개 · 재호출 안 함</summary>
          <RecordedResults unit={unit} rows={previous} latest />
        </details>
      )}
      {rows.length > 0 && (
        <div className="results85">
          <GroupTitle
            action={
              <ReviewButton
                unit={unit}
                count={calls}
                scope={
                  u.kind === 'api'
                    ? { job: u.key, id: JSON.stringify([u.key, u.connectionId]) }
                    : u.kind === 'job'
                      ? { job: u.key }
                      : {}
                }
              />
            }
          >
            조회 결과
          </GroupTitle>
          <RecordedResults unit={unit} rows={rows} />
        </div>
      )}
      {u.keys.map((key) => {
        const d = r.jobs[key]?.timeline?.filter((e) => e.attempt === r.jobs[key].current_attempt).at(-1)
        if (!d || d.held || u.kind === 'api') return null
        return (
          <div className="decisionLog84" key={key}>
            <div className="line84">
              <b>{r.definition.nodes[key].name}</b>
              <strong>{d.label}</strong>
            </div>
            <small>{d.checks?.join(' · ')}</small>
            {d.note && <p>{d.note}</p>}
          </div>
        )
      })}
      {u.kind === 'api' && !full && !packet.finishedWhole && !cancelled && !pending && (
        <p className="neutral84">
          <Info size={14} />
          API만 조회했습니다. 작업은 완료 처리되지 않습니다.
        </p>
      )}
      {next && !waiting && !pending && !cancelled && (
        <div className="next84">
          <GitBranch size={16} />
          <div>
            <small>
              {tail?.caption || '다음 작업'} · {full ? '현재 위치' : '다음 작업은 실행하지 않음'}
            </small>
            <b>{next.name}</b>
            {full && (
              <small>
                {trial ? '이 초안에서 이어지는 작업입니다.' : '이 회차에서 이어서 수행할 수 있어요.'}
              </small>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export function RunDecision({ packet, submit, busy, slot, drafts, hasEvidence, headingAbove, handover }) {
  const r = packet.run
  const d = pendingDecisions(r)
  if (!d) return null
  if (!r.can_write || !r.jobs[d.node.id]?.can_decide)
    return <p className="hold84">이 작업은 판정 권한이 있는 담당자가 확인해야 합니다.</p>
  return (
    <RunDecisionFields
      key={r.id + d.node.id + r.revision}
      {...{
        r,
        d,
        submit,
        busy,
        slot,
        drafts,
        hasEvidence,
        headingAbove,
        handover,
        trial: !!packet.trial,
      }}
    />
  )
}
function RunDecisionFields({
  r,
  d,
  submit,
  busy,
  slot,
  drafts,
  hasEvidence,
  headingAbove,
  handover,
  trial,
}) {
  const { node, checks, held, needsNote } = d
  const draftKey = JSON.stringify([r.id, d.node.id, r.revision])
  const initial = drafts.current.get(draftKey)
  const [ids, check] = useState(initial?.ids ?? (handover ? [] : held?.check_ids) ?? [])
  const [note, write] = useState(initial?.note ?? (handover ? null : held?.note) ?? '')
  const [draftNotes, keepNotes] = useState(
    initial?.draftNotes ?? (handover && held ? { unknown: held.note } : {}),
  )
  const [verdict, choose] = useState(initial?.verdict ?? (node.route?.judge ? '' : 'completed'))
  const [revised, flagEdit] = useState(false)
  function changeHandover(v) {
    flagEdit(false)
    keepNotes({ ...draftNotes, [verdict]: note })
    // A first answer to a branch has the same evidence as the pending question.
    // Waiting/declining has separate notes and can never keep a signed checklist.
    const firstAnswer = !verdict && ['completed', 'action_required'].includes(v)
    if (!firstAnswer) {
      write(draftNotes[v] ?? '')
      check([])
    }
    choose(v)
  }
  function reviseHandover(value) {
    if (ids.length && value !== note) {
      check([])
      flagEdit(true)
    }
    write(value)
  }
  useEffect(() => {
    drafts.current.set(draftKey, { ids, note, verdict, draftNotes })
    if (drafts.current.size > 6) drafts.current.delete(drafts.current.keys().next().value)
  }, [ids, note, verdict, draftKey, draftNotes])
  const unchecked = verdict === 'unchecked'
  const hold = verdict === 'unknown'
  const gap = !hold && !unchecked && checks.some((c) => !ids.includes(c.id))
  const required = unchecked || hold || needsNote || !!handover?.fallback
  const valid = verdict && !gap && (!required || note.trim())
  const options = node.route?.judge ? ['completed', 'action_required'] : []
  const ref = useRef()
  const form103 = useRef(null)
  function visitRequired() {
    const el = form103.current?.querySelector(
      gap && !(handover?.draft && required && !note.trim())
        ? 'input[type=checkbox]:not(:checked)'
        : !verdict
          ? 'select'
          : 'textarea',
    )
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'center', inline: 'nearest' })
  }
  useLayoutEffect(() => {
    if (ref.current?.getClientRects().length) ref.current.focus({ preventScroll: true })
  }, [])
  return (
    <section
      ref={form103}
      className="decide84"
      aria-label="담당자 확인"
      data-has-evidence={hasEvidence || undefined}
    >
      {!headingAbove && (
        <div className="line84">
          <b ref={ref} tabIndex={-1}>
            {node.name}
          </b>
          <span>담당자 확인</span>
        </div>
      )}
      {held && (
        <p className="hold84">
          보류한 작업입니다.{' '}
          {handover && held.note ? '보류 사유 · ' + held.note : '남은 항목을 확인하고 판정하세요.'}
        </p>
      )}
      {handover ? (
        <ReviewActions
          required={required}
          brief={handover}
          {...{ trial, checks, ids, check, verdict, note, busy }}
          choose={changeHandover}
          write={reviseHandover}
        />
      ) : (
        <>
          {needsNote && (
            <div className="sourceGap105">
              {node.confirmation_note_required
                ? '이 작업에는 확인 메모가 필요해요.'
                : '확인에 필요한 조회 결과가 없어요. 직접 확인한 근거를 메모해야 진행할 수 있어요.'}
            </div>
          )}
          <p>{node.confirmation_notes || node.instructions || node.completion?.rule}</p>
          {!hasEvidence && node.review_source?.field && (
            <AssignedValue run={r} source={node.review_source} />
          )}
          {checks.length > 0 && (
            <fieldset>
              <legend>
                확인 항목 · {ids.length} / {checks.length}
              </legend>
              {checks.map((c) => (
                <label className="tick84" key={c.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(c.id)}
                    disabled={busy}
                    onChange={(e) =>
                      check(e.target.checked ? [...ids, c.id] : ids.filter((k) => k !== c.id))
                    }
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </fieldset>
          )}
          <label className="field84">
            <b>판정</b>
            <span className="select">
              <select
                aria-label="담당자 판정"
                value={verdict}
                onChange={(e) => choose(e.target.value)}
                disabled={busy}
              >
                {options.length ? (
                  <option disabled value="">
                    판정 선택
                  </option>
                ) : (
                  <option value="completed">확인 완료</option>
                )}
                {options.map((k) => (
                  <option key={k} value={k}>
                    {verdictName(node, k)}
                  </option>
                ))}
                <option value="unknown">판정 보류</option>
                <option value="unchecked">확인 불가</option>
              </select>
              <ChevronDown size={15} />
            </span>
          </label>
          {verdict && !unchecked && !hold && node.route?.judge && (
            <p className="signal84">
              <GitBranch size={14} />
              {(() => {
                const id = verdict === 'action_required' ? node.route.rules[0]?.to : node.route.otherwise
                return id && !r.unit84?.keys.includes(id) && r.unit84
                  ? '선택 범위에서 종료 · ' + (r.definition.nodes[id]?.name || '다음 작업') + ' 미실행'
                  : id
                    ? '다음 작업 · ' + r.definition.nodes[id]?.name
                    : '여기서 종료'
              })()}
            </p>
          )}
          <label className="field84">
            <b>
              {unchecked ? '확인 불가 사유' : hold ? '보류 및 인계 메모' : '확인 메모'}
              {required ? ' (필수)' : ' (선택)'}
            </b>
            <textarea
              className="field-input"
              aria-label="확인 메모"
              rows={required ? 2 : 1}
              value={note}
              maxLength={1200}
              placeholder={
                hold
                  ? '다음 담당자가 확인할 내용을 적어주세요.'
                  : unchecked
                    ? '확인할 수 없는 이유를 적어주세요.'
                    : '판정 근거나 인계 내용을 적어주세요.'
              }
              onChange={(e) => write(e.target.value)}
              disabled={busy}
            />
          </label>
        </>
      )}
      {slot &&
        createPortal(
          <>
            {!valid && (
              <button
                type="button"
                onClick={visitRequired}
                className="reason86 required103"
                aria-live="polite"
              >
                {gap
                  ? handover?.draft && required && !note.trim()
                    ? '메모를 먼저 작성하세요.'
                    : revised
                      ? '메모가 바뀌었어요. 다시 읽고 체크하세요.'
                      : '남은 확인 항목 ' + checks.filter((c) => !ids.includes(c.id)).length + '개'
                  : !verdict
                    ? '판정을 선택하세요.'
                    : unchecked
                      ? '확인 불가 사유를 남기세요.'
                      : hold
                        ? '보류 사유를 남기세요.'
                        : '메모를 남기세요.'}
                <ChevronRight size={14} aria-hidden />
              </button>
            )}
            <button
              className="submit84 blue84"
              type="button"
              disabled={!valid || busy}
              onClick={() =>
                submit({ decision: { key: node.id, check_ids: ids, verdict, note: note.trim() } })
              }
            >
              <Check size={16} />
              {unchecked
                ? unverified(r.definition.name) + '으로 마치기'
                : hold
                  ? '보류하고 메모 남기기'
                  : node.route?.judge
                    ? '판정 기록'
                    : handover?.caption
                      ? handover.caption + ' 확인 완료'
                      : '확인 완료'}
            </button>
          </>,
          slot,
        )}
    </section>
  )
}
export function ScopeInputs({ packet, plan, submit, busy, slot, people }) {
  const { bridge } = useWork()
  const { run, files } = packet
  const key = run.path.current
  const node = run.definition.nodes[key]
  const job = run.jobs[key]
  const [items, set] = useState(() =>
    Object.fromEntries(
      files.map((f) => [
        f.id,
        job.effective_inputs?.[f.id] ?? run.inputs[f.id] ?? (f.type === 'files' ? [] : undefined),
      ]),
    ),
  )
  const loadOptions = (query, signal) =>
    bridge.inspect(
      'options',
      { ...query, ...(packet.trial ? { try_window: bridge.memory.tryWindow } : {}) },
      signal,
    )
  if (!job.can_execute) return <p className="hold84">배정된 담당자가 입력해야 합니다.</p>
  const disabled = busy || !run.can_write || files.some((f) => f.required && !hasInputValue(items[f.id]))
  const sends = files.filter((f) => f.purpose === 'analysis')
  const receivers = plan.calls.filter((c) => c.key === key)
  return (
    <fieldset className="form84 scopeFiles86" disabled={busy || !run.can_write}>
      <legend>{run.definition.nodes[key].name}</legend>
      {files.map((field) => (
        <JobInput
          key={field.id}
          inlineGrid
          {...{ run, bridge, field, node, people, loadOptions }}
          fileOperation={fileReceiver(field, receivers)?.op}
          values={items}
          change={(value) => set((prev) => editInput(files, prev, field.id, value))}
        />
      ))}
      {sends.length > 0 && (
        <div className="hold84">
          <b>원본 파일을 받을 API</b>
          {sends.map((f) => {
            const target = fileReceiver(f, receivers)
            return (
              <p key={f.id}>
                {items[f.id]?.map((v) => v.name).join(', ') || f.name || f.label} →{' '}
                {[target?.op?.service, target?.title || plan.title, target?.op?.url]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )
          })}
          <p>선택한 원본을 전송합니다. 파일과 받을 API를 확인하세요.</p>
        </div>
      )}
      {slot &&
        createPortal(
          <button
            type="button"
            className="submit84 blue84"
            disabled={disabled}
            onClick={() => submit({ attach: { key, files: items } })}
          >
            {sends.length
              ? '원본 파일 전송'
              : files.every((f) => f.type === 'files')
                ? '첨부 확인'
                : '입력 확인 후 계속'}
          </button>,
          slot,
        )}
    </fieldset>
  )
}
export function RunNotice({ editing, external, calls }) {
  const effect = external
    ? '연결된 API를 실제로 호출합니다.'
    : calls
      ? '내장 API의 고정 데이터를 조회합니다.'
      : ''
  return (
    <>
      {editing ? '초안을 저장한 뒤 실행합니다. ' : ''}
      {effect} {editing ? '팀 실행 기록에는 남지 않습니다.' : '팀 실행 기록에 남습니다.'}
    </>
  )
}

export function RunPanel({ proc, unit }) {
  const { record } = useWork()
  const { target, p, packet, send, put, live, showCurrent, busy } = unit
  const fallback = packet?.run?.unit84 && packet.run.version !== proc.version ? packet.run : null
  const selectedPlan = useMemo(
    () => (fallback ? openPlan(fallback.definition, unit.ops) : p),
    [p, fallback, unit.ops],
  )
  const connected = live && live.version === proc.version && canJoin(p, target, live)
  const linkedPlan = connected && (!packet || packet.full)
  const config = useMemo(
    () => planScope(selectedPlan, target, linkedPlan ? live : null),
    [target, linkedPlan ? live : null, selectedPlan],
  )
  const frozen = useRef(null)
  const plan = packet && frozen.current ? frozen.current : config
  const [values, set] = useState(() => preparedValues(config, unit.draft99, packet?.run.inputs))
  const [error, warn] = useState('')
  const [cancel, confirmCancel] = useState(false)
  const scroll = useRef(null)
  const head = useRef(null)
  const waitRef = useRef(null)
  const [decisionSlot, setDecisionSlot] = useState(null)
  const trial = !!packet?.trial
  const waiting = packet?.waiting
  const helper =
    waiting &&
    packet?.run?.version === proc.version &&
    reviewBrief(unit.p, packet.run.path.current, { run: packet.run })
  const interrupted = !!(packet?.paused || packet?.files?.length)
  const stopping = waiting || interrupted
  const u = plan.unit
  const external = plan.calls.some((c) => !c.op.local)
  const blocked = live && !connected && !packet?.full
  const [factory, setFactory] = useState(live?.factory_id || '')
  const forPlant = unit.base.definition.execution_scope === 'factory'
  const invalid =
    !unit.base.canStart && !forPlant
      ? '이 시스템의 수행 권한이 필요합니다.'
      : forPlant && !factory
        ? '수행할 공장을 선택하세요.'
        : validateScope(plan, values)
  const continuation = packet?.full && packet?.run.status === 'open'
  const editable = !packet
  const resumeSame = packet?.run?.unit84 && packet.run.status === 'open'
  const enter = target.kind === 'stage' && !linkedPlan ? (entry) => unit.open({ ...target, entry }) : null
  function update(key, v) {
    if (!editable || busy) return
    if (packet) put(null)
    warn('')
    unit.prepare99(key, v)
    set((a) => ({ ...a, [key]: v }))
  }
  function reset() {
    put(null)
    warn('')
    confirmCancel(false)
    frozen.current = null
    if (linkedPlan) set({ ...config.values })
  }
  async function execute(action = {}) {
    if (busy) return
    warn('')
    const follow = !!(action.decision || action.cancel || action.resume || action.attach)
    const current = follow ? packet.run : connected ? live : null
    const args = {
      pick: target,
      inputs: values,
      factory_id: factory,
      ...(current ? { run_id: current.id, revision: current.revision } : {}),
      ...action,
    }
    try {
      if (!follow) {
        frozen.current = plan
      }
      const reply = await send(args)
      if (reply?.issue) warn(reply.issue)
      confirmCancel(false)
    } catch (e) {
      warn(e.message || '입력값을 확인하고 다시 실행하세요.')
    }
  }
  useLayoutEffect(() => {
    head.current?.focus({ preventScroll: true })
  }, [])
  useLayoutEffect(() => {
    if (!packet) return
    if (scroll.current) scroll.current.scrollTop = 0
    if (
      waiting &&
      scroll.current &&
      waitRef.current &&
      scroll.current.scrollHeight > scroll.current.clientHeight
    )
      scroll.current.scrollTop = Math.max(
        0,
        waitRef.current.getBoundingClientRect().top - scroll.current.getBoundingClientRect().top - 10,
      )
  }, [packet?.run?.revision, packet?.run?.id, waiting])
  async function finishWhole() {
    try {
      await send({ action: 'finish84', run_id: packet.run.id, revision: packet.run.revision })
    } catch (e) {
      warn(e.message || '수행을 마치지 못했습니다.')
    }
  }
  const action = execute
  const headerTitle = plan.title
  const backTo = () => {
    if (!live) return
    showCurrent()
  }
  return (
    <aside
      className="wb76 wb77 unitPanel84 inspector85 execution85"
      onClickCapture={unit.guardRunClick}
      aria-label="실행 패널"
      data-scope84={target.kind}
      data-phase={unit.motion ? 'running' : waiting ? 'confirm' : packet ? 'receipt' : 'prepare'}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !busy) {
          e.stopPropagation()
          e.preventDefault()
          if (cancel) confirmCancel(false)
          else unit.close()
        }
      }}
    >
      <PanelHeading
        type={target.kind}
        tag={scopeLabel[target.kind] + ' 실행'}
        meta={
          target.kind === 'stage'
            ? u.no + '단계'
            : target.kind === 'job'
              ? u.no + ' · ' + plan.stage.name
              : plan.job.no + ' ' + plan.job.title
        }
        title={headerTitle}
        headRef={head}
        close={unit.close}
        closeLabel="실행 패널 닫기"
        disabled={busy}
      />
      {!unit.motion && !packet && forPlant && (
        <label className="plant86">
          수행 공장
          <select
            value={factory}
            disabled={busy || !!connected}
            onChange={(e) => setFactory(e.target.value)}
          >
            <option value="">공장 선택</option>
            {unit.base.factories.map((f) => (
              <option value={f.id} key={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {unit.motion && (
        <RunTarget run={unit.motion.run} fields={plan.fields} values={values} trial={unit.motion.trial} />
      )}
      {!unit.motion && packet && (
        <RunTarget run={packet.run} fields={plan.fields} values={values} trial={trial} />
      )}
      <div className="unitScroll84" ref={scroll}>
        {unit.motion && <RunProgress unit={unit} />}
        {!unit.motion && (
          <>
            {fallback && (
              <div className="hold84">
                이 수행은 {fallback.version}판 기준입니다. 왼쪽 흐름은 현재 게시된 {proc.version}판입니다.
              </div>
            )}
            {packet && (
              <RunReceipt
                unit={unit}
                key={packet.run.id + '-' + packet.run.revision}
                packet={packet}
                plan={plan}
              />
            )}
            {!!packet?.files?.length && (
              <ScopeInputs
                people={unit.base.people}
                key={packet.run.id + packet.run.path.current}
                {...{ packet, plan, busy }}
                submit={action}
                slot={decisionSlot}
              />
            )}
            {packet?.paused && !error && (
              <p className="hold84">
                확인된 결과는 유지됩니다. 현재 작업부터 이어서 수행하거나 취소할 수 있습니다.
              </p>
            )}
            {waiting && (
              <div ref={waitRef}>
                {helper && (
                  <BriefResults
                    brief={helper}
                    inspect={(e, v) => unit.inspectData(e, { job: v.job, id: v.id, field: v.ref?.field })}
                  />
                )}
                <RunDecision
                  handover={helper}
                  hasEvidence={!!helper}
                  packet={packet}
                  submit={action}
                  busy={busy}
                  drafts={unit.decisionDrafts}
                  slot={decisionSlot}
                />
              </div>
            )}
            {!packet && blocked && (
              <div className="hold84">
                <b>진행 중인 수행이 있습니다</b>
                <p>진행 중인 회차에서 현재 작업을 선택하세요.</p>
                {live.path?.current && (
                  <button type="button" className="subtle84" onClick={backTo}>
                    현재 작업 · {live.definition.nodes[live.path.current].name}
                    <ChevronRight size={13} />
                  </button>
                )}
              </div>
            )}
            {!packet && connected && (
              <div className="live84">
                진행 중인 회차에 이어서 수행합니다. 이미 실행한 API는 건너뜁니다.
              </div>
            )}
            <details
              onToggle={(e) => {
                if (packet && e.currentTarget === e.target && e.currentTarget.open) {
                  const el = e.currentTarget
                  requestAnimationFrame(() =>
                    el
                      .querySelector('input,select,textarea,.fixed84')
                      ?.scrollIntoView({ block: 'nearest' }),
                  )
                }
              }}
              key="parameters"
              className={'setup84' + (!packet ? ' opened84' : '')}
              open={!packet}
            >
              <summary>
                <span>{editable ? '입력값 확인·수정' : '실행에 사용한 값'}</span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <fieldset className="form84" disabled={busy}>
                <RunParameters
                  key="fields"
                  plan={plan}
                  pick={target}
                  values={values}
                  update={update}
                  selectEntry={packet ? null : enter}
                  last={unit.last.current}
                  blocked={busy}
                  readOnly={!editable}
                />
              </fieldset>
            </details>
            {stopping && !trial && resumeSame && packet.run.can_write && !cancel && (
              <button
                type="button"
                disabled={busy}
                className="stop86"
                onClick={() => confirmCancel(true)}
              >
                수행 취소
              </button>
            )}
          </>
        )}
      </div>
      <footer className="unitFoot84">
        {(error || (editable && invalid)) && (
          <p className="footError84" role="alert">
            <CircleAlert size={15} />
            {error || invalid}
          </p>
        )}
        {stopping ? (
          <>
            {cancel && <p className="footError84">진행 중인 수행을 취소하고 기록을 남길까요?</p>}
            {cancel ? (
              <div className="buttons84">
                <button
                  type="button"
                  disabled={busy}
                  className="submit84 danger84"
                  onClick={() => action({ cancel: true })}
                >
                  취소 기록
                </button>
                <button type="button" className="submit84" onClick={() => confirmCancel(false)}>
                  계속 수행
                </button>
              </div>
            ) : (
              <div className="decideFoot86" ref={setDecisionSlot}>
                {trial && (
                  <button type="button" disabled={busy} className="submit84" onClick={unit.close}>
                    편집으로
                  </button>
                )}
                {packet.paused && (
                  <button
                    type="button"
                    className="submit84 blue84"
                    disabled={busy || !packet.run.can_write}
                    onClick={() => action({ resume: true })}
                  >
                    {packet.run.path.current ? '현재 작업 재시도' : '회차 마치기'}
                  </button>
                )}
              </div>
            )}
          </>
        ) : trial ? (
          <>
            <p>초안 실행 결과입니다. 팀 실행 기록에는 남지 않습니다.</p>
            <div className="buttons84">
              <button type="button" className="submit84" onClick={reset}>
                <RotateCcw size={15} />
                입력으로
              </button>
              <button type="button" className="submit84 blue84" onClick={unit.close}>
                편집으로
              </button>
            </div>
          </>
        ) : packet ? (
          <>
            <p>
              {packet.run.status === 'cancelled'
                ? '수행 취소 기록을 남겼습니다.'
                : packet.finishedWhole
                  ? '이 회차를 마치고 실행 기록에 저장했습니다.'
                  : continuation
                    ? packet.run.path.current
                      ? '진행 중인 절차에 반영했습니다.'
                      : '마지막 작업까지 진행했습니다. 회차를 마치면 기록에 남습니다.'
                    : '선택한 범위의 결과를 실행 기록에 저장했습니다.'}
            </p>
            <div className="buttons84">
              <button type="button" className="submit84" onClick={fallback ? unit.close : reset}>
                <RotateCcw size={15} />
                {fallback ? '현재 판으로' : '입력으로'}
              </button>
              {continuation ? (
                packet.run.path.current ? (
                  <button type="button" className="submit84 blue84" onClick={backTo}>
                    현재 작업 보기
                  </button>
                ) : (
                  <button type="button" className="submit84 blue84" disabled={busy} onClick={finishWhole}>
                    회차 마치기
                  </button>
                )
              ) : (
                <button
                  type="button"
                  className="submit84 blue84"
                  onClick={() => record(packet.run.id, packet.run.unit84?.entry || packet.unit.entry)}
                >
                  <History size={15} />
                  실행 기록
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <p>
              {busy ? (
                <>
                  <LoaderCircle size={14} className="spin84" />
                  선택한 범위를 실행하고 있습니다.
                </>
              ) : blocked ? (
                '진행 중인 회차에서 현재 작업을 선택하세요.'
              ) : connected ? (
                '현재 회차에 이어서 수행합니다.'
              ) : (
                <RunNotice editing={unit.editing} external={external} calls={plan.calls.length} />
              )}
            </p>
            <div className="buttons84">
              <button
                type="button"
                className="submit84 blue84"
                disabled={!!invalid || !!blocked || busy}
                onClick={() => execute()}
              >
                <Play size={15} />
                {target.kind === 'api' ? 'API 호출' : target.kind === 'stage' ? '단계 실행' : '작업 실행'}
              </button>
            </div>
          </>
        )}
      </footer>
    </aside>
  )
}
