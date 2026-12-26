import { Wire87, RequestRows87, requestLabel87 } from './api87/Trace.jsx'
import { issueLabel91, sensitive } from './graph89/wires.js'
import { useActivity94, begin94, read94 } from './workspace94/session.js'
import { canvasKey92 } from './workspace92/continuity.js'
import { completed93, readable93, marks93 } from './flow93/model.js'
import { Progress93 } from './flow93/Progress.jsx'
import { ReviewButton91 } from './io91/Inspector.jsx'
import { GraphCalls91 } from './io91/Graph.jsx'
import { selectLink91, selectedJob91 } from './io91/view.js'
import { describe90 } from './io91/describe.js'
import { wholePick, restoreWhole } from './graph89/whole.js'
import { scopedInput84, present84 } from './unit84.js'
import { JobInput } from './RunInputs.jsx'
import { editInput, optionValue } from './actions.js'
import { runSelection, resumePacket } from './run86.js'
import { createPortal } from 'react-dom'
import { Target86, Assigned86 } from './Focus86.jsx'
import { transfers85 } from './ports85.js'
import { SideHead85, RunSteps85, GroupTitle85 } from './Inspector85.jsx'
import { useState, useRef, useMemo, useEffect, useLayoutEffect } from 'react'
import {
  Check,
  ChevronRight,
  ChevronDown,
  FlaskConical,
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
import { useWork } from './shared.jsx'
import { ParamValue } from './workbench/Input.jsx'
import { FileField } from './workbench/Files.jsx'
import {
  calls84,
  canJoin84,
  decisions84,
  emptyLabel84,
  groupOf84,
  openPlan84,
  pickKey84,
  plan84,
  priorValue84,
  scopeLabel84,
  validate84,
} from './unit84.js'
import { verdictName } from './impact.js'
import { needsFollowUp, unverified } from './facts83.js'

export function useGraph84({ proc, base, active, pick, reenter, resetFocus }) {
  const { bridge, route, refresh, back, launch, resume: resumeWork, data } = useWork()
  const [live, replaceLive] = useState(base.live || null)
  const [issue, warn] = useState('')
  const plan = base.p
  useEffect(() => {
    if (!active) {
      replaceLive(null)
      return
    }
    const ctrl = new AbortController()
    bridge
      .inspect('state', { run_id: active.id }, ctrl.signal)
      .then(({ run }) => {
        if (!ctrl.signal.aborted && run.workflow_id === proc.id)
          replaceLive(run.status === 'open' ? run : null)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) warn(e.message)
      })
    return () => ctrl.abort()
  }, [active?.id, active?.updated_at, proc.id])
  const [target, setTarget] = useState(() => live?.unit84 || null)
  const [packet, put] = useState(() => (live?.unit84 ? resumePacket(live) : null))
  const [io, see] = useState(() => {
    const saved = read94(canvasKey92(proc.id, proc.version))?.io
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
  const paused89 = useRef(null)
  const [motionLocal, animate] = useState(null)
  const sending = useActivity94(bridge).get(proc.id)
  const motion = motionLocal || (sending?.version === proc.version ? sending.frame : null)
  const [panelWidth, resizePanel] = useState(null)
  const returnIO = useRef(null)
  const watch93 = useRef(false)
  const reading93 = useRef(false)
  reading93.current = !!route.reader
  const follow93 = useRef(true)
  const [position93, locate93] = useState(0)
  const pulse93 = useRef(null)
  const recentPress = useRef(null)
  // A fast response can replace the Start control with a human decision
  // directly under the pointer. One double-click must never submit both.
  function guardRunClick93(event) {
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
  function returnToRun93() {
    see(null)
    watch93.current = false
    follow93.current = true
    locate93((n) => n + 1)
    requestAnimationFrame(() => {
      const panel = document.querySelector('.book92 .execution85')
      const heading = panel?.querySelector('.decide84 b[tabindex],.nowTitle93,.unitHeading84')
      heading?.focus({ preventScroll: true })
      if (panel?.getClientRects().length && window.innerWidth <= 760)
        panel.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    })
  }
  function inspect90(e, selected) {
    if (busy && !readable93(completed, selected)) return
    if (!io) watch93.current = busy
    if (e?.currentTarget && !e.currentTarget.closest('.ioPanel90')) returnIO.current = e.currentTarget
    // The top-level Edit action reads the current job from the route.
    const job = proc.byId.get(selected?.job)
    if (!busy && !target && job && route.job !== job.id) pick(job, false, false)
    // Hold the selected job even in the all-API view, where no specific API is selected.
    const next = selected || {}
    see(
      busy && !next.job && !next.id
        ? { ...next, hold93: io?.hold93 || io?.job || motion?.call.key }
        : next,
    )
  }
  function inspectLink(e, from, to, link) {
    const selected = selectLink91(ioCalls, from, to, link)
    if (busy && (!selected || !readable93(completed, selected))) return
    if (!selected) return inspect90(e, { job: to })
    const back = io?.link ? io.back : io || { job: to }
    inspect90(e, { ...selected, back })
  }
  function hide90() {
    see(null)
    watch93.current = false
    follow93.current = true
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
    see(null)
    setTarget(null)
    put(null)
    if (from.current?.isConnected) from.current.focus({ preventScroll: true })
  }
  function open(next, event, force = false) {
    if (busy || !canOpen.current || (!plan.byId.has(next?.key) && next !== live?.unit84)) return
    try {
      if (next !== live?.unit84 && !base.supported)
        throw Error('승인 또는 실행 순서를 확인해야 합니다. 전체 수행에서 확인하세요.')
      if (next !== live?.unit84) plan84(plan, next, live && canJoin84(plan, next, live) ? live : null)
      warn('')
    } catch (e) {
      // A retired or restricted API must not strand the existing run.
      // The original run controls need no executable graph to record a cancellation.
      if (next.kind === 'all' && active && !active.unit84 && live?.id === active.id)
        return resumeWork(active)
      warn(e.message)
      return
    }
    follow93.current = true
    recentPress.current = null
    see(null)
    showHistory(null)
    if (!force && target && pickKey84(target) === pickKey84(next)) {
      if (route.reader || route.detail) pick(proc.byId.get(next.entry || next.key), false, false)
      resetFocus()
      document.querySelector('.unitPanel84 .unitHeading84')?.focus({ preventScroll: true })
      return
    }
    if (event?.currentTarget) from.current = event.currentTarget
    if (next.kind === 'all') {
      resetFocus()
      const resumeRun =
        live?.path && !live.unit84 && live.version === proc.version
          ? restoreWhole(plan, live)
          : !live
            ? paused89.current
            : null
      setTarget(wholePick(plan))
      put(resumeRun)
      bump((n) => n + 1)
      pick(proc.byId.get(resumeRun?.run.path.current || next.key), false, false)
      return
    }
    const resume =
      live?.unit84 &&
      next.kind === live.unit84.kind &&
      (next === live.unit84 ||
        (live.version === proc.version &&
          (next.kind === 'stage'
            ? groupOf84(plan, next.key).key === live.unit84.stage
            : next.key === live.unit84.key &&
              (next.kind !== 'api' || next.connectionId === live.unit84.connectionId))))
    if (resume) next = live.unit84
    resetFocus()
    setTarget(next)
    put(resume ? resumePacket(live) : null)
    bump((n) => n + 1)
    const selected = proc.byId.get(next.entry || next.key)
    if (selected && (!resume || live.version === proc.version)) pick(selected, false, false)
  }
  function openWhole(event) {
    if (busy) return
    // A pre-graph run or a historical publication retains its original
    // approval and recovery surface. Never join it to a different graph.
    if (
      !live?.unit84 &&
      (!base.supported ||
        !plan.steps.length ||
        (active && (!live?.path || live.version !== proc.version || live.id !== active.id)))
    ) {
      if (active) resumeWork(active)
      else launch({ kind: 'work', workflowId: proc.id, systemId: proc.system_id, version: proc.version })
      return
    }
    open(
      live?.unit84 || wholePick(plan),
      event,
      (!!live && packet?.run?.id !== live.id) || (!!packet && packet.run.status !== 'open'),
    )
  }
  useEffect(() => {
    if (reenter?.id === proc.id) openWhole({ currentTarget: document.querySelector('.prepareProcedure') })
  }, [reenter])
  useEffect(() => {
    if (live && route.resume84 === live.id && reenter?.id !== proc.id) openWhole()
  }, [route.resume84])
  function leaveTrial() {
    paused89.current = null
    put(null)
  }
  const showCurrent = () => openWhole()
  async function send(command) {
    if (!canOpen.current || busy) return
    const pending94 = begin94(bridge, proc, !!command.trial)
    canOpen.current = false
    follow93.current = true
    setBusy(true)
    // This observer is called before a job is dispatched. Its snapshot contains
    // only earlier, settled calls. The dispatcher never waits for an effect.
    let lastFrame = packet?.run
    function publishFrame(run) {
      try {
        const now = performance.now()
        const from = lastFrame?.id === run.id ? lastFrame.path.receipts.length : 0
        pulse93.current = {
          run,
          from,
          at: now,
          fast: now - (pulse93.current?.at ?? -Infinity) < 310,
          hidden: document.hidden,
          cancel: !!command.cancel,
        }
      } catch {
        pulse93.current = null
      }
      lastFrame = run
    }
    try {
      const result = await runSelection(
        bridge,
        base,
        {
          action: 'scope84',
          workflow_id: proc.id,
          version: proc.version,
          ...command,
        },
        (progress) => {
          const frame = { ...progress, apiCount: plan.byId.get(progress.call.key)?.calls.length || 1 }
          pending94.frame(frame)
          if (alive.current) {
            publishFrame(progress.run)
            animate(frame)
          }
        },
      )
      if (result.whole) paused89.current = result.trial && result.run.status === 'open' ? result : null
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
        if (result.whole && !reading93.current) {
          const selected = r.path.current || r.path.receipts.at(-1)?.job_id
          if (selected) pick(proc.byId.get(selected), false, false)
        }
        if (!result.trial && r.status === 'completed' && r.version === proc.version) last.current = result
      }
      return result
    } catch (e) {
      // A timed-out request may already have been committed. Refresh the
      // ledger before offering another action, never automatically replay it.
      if (!command.trial) await refresh(true).catch(() => {})
      throw e
    } finally {
      pending94.end()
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
  const example =
    !previous &&
    base.canStart &&
    proc.version === 1 &&
    ['inspection', 'shift'].includes(proc.alias) &&
    plan.steps.every((j) => j.calls.every((c) => c.op?.local && c.op.can_use !== false))
  const source = !live && !target && !packet && proc.graph_execution && (previous || example)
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
      let result
      if (previous) {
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
        result = { ...restoreWhole(plan, run), waiting: false, inputKey: '', history91: true }
      } else {
        // Only the two original built-in procedures have this explicit example.
        // Use the normal isolated trial; never create an execution history entry.
        result = await runSelection(bridge, base, {
          pick: wholePick(plan),
          trial: true,
          workflow_id: proc.id,
          version: proc.version,
          inputs: { [proc.alias === 'inspection' ? 'device' : 'eq']: 'EQ-0007' },
        })
        if (result.issue) throw Error(result.issue)
        result = { ...result, waiting: false, inputKey: '', example90: true }
      }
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
    if (source && history && (previous ? history.run.id === previous.id : history.example90))
      return history
    if (target || !live?.path || live.version !== proc.version || !base.supported) return null
    if (live.unit84) return resumePacket(live)
    // Reading the graph must still work if access to a linked API has changed.
    try {
      return restoreWhole(plan, live)
    } catch {
      return null
    }
  }, [motion, packet, target, live, proc.version, base.supported, plan, source, previous, history])
  const calls = useMemo(() => calls84(display?.run), [display?.run])
  const ioCalls = useMemo(() => describe90(plan, calls, display, motion), [plan, calls, display, motion])
  const completed = useMemo(() => completed93(ioCalls), [ioCalls])
  const marks = useMemo(() => marks93(display, motion), [display, motion])
  return {
    completed,
    follow93,
    position93,
    returnToRun93,
    pulse93,
    watch93: watch93.current,
    guardRunClick93,
    p: plan,
    historyAction: source ? (previous ? '최근 결과' : '예시 보기') : null,
    toggleHistory,
    version: proc.version,
    io,
    inspect90,
    inspectLink,
    ioJob: selectedJob91(io, ioCalls) || io?.hold93,
    panelWidth,
    resizePanel,
    hide90,
    ioCalls,
    display,
    motion,
    leaveTrial,
    openWhole,
    back,
    source89: route.source89?.proc === proc.id ? route.source89 : null,
    base,
    issue,
    warn,
    ops: base.ops,
    target,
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
    decisionDrafts,
    activeKey:
      packet?.run.unit84 && packet.run.version !== proc.version
        ? null
        : motion?.call.key ||
          (packet?.waiting || packet?.inputKey || packet?.files?.length
            ? packet.run.path.current
            : target?.kind === 'all'
              ? packet?.run.path.receipts.at(-1)?.job_id || target.key
              : target?.entry || target?.key),
  }
}

const PlayTag = ({ children }) => (
  <>
    <Play aria-hidden="true" size={12} strokeWidth={2.15} />
    {children}
  </>
)
export function StageRun84({ unit, k }) {
  const j = unit.p.byId.get(k)
  const s = groupOf84(unit.p, k)
  const focused = unit.target?.kind === 'stage' && groupOf84(unit.p, unit.target.key) === s
  return (
    <button
      type="button"
      className="launch84 stageRun84"
      data-stage84={s.key}
      aria-label={j.stage + '단계 실행 · ' + s.name}
      aria-pressed={focused}
      onClick={(e) => unit.open({ kind: 'stage', key: s.steps[0].key }, e)}
      disabled={unit.busy}
    >
      <PlayTag>{j.stage}단계 실행</PlayTag>
    </button>
  )
}
export function JobRun84({ unit, k }) {
  const j = unit.p.byId.get(k)
  return (
    <button
      type="button"
      className="launch84 jobRun84"
      title={j.no + ' ' + j.title + ' · 이 작업만 시험하거나 수행'}
      aria-label={j.no + ' ' + j.title + ' · 작업 실행'}
      aria-pressed={unit.target?.kind === 'job' && unit.target.key === k}
      disabled={unit.busy}
      onClick={(e) => unit.open({ kind: 'job', key: k }, e)}
    >
      <Play aria-hidden="true" size={14} strokeWidth={2.2} />
    </button>
  )
}
export function ApiRun84(props) {
  return <GraphCalls91 {...props} />
}

export function Mark84({ unit, k }) {
  const mark = unit.marks.get(k)
  return mark ? (
    <span className={'mark84 ' + (mark.warn ? 'attention84' : '')} data-state93={mark.state}>
      {mark.running ? (
        <LoaderCircle className="spin84" size={13} />
      ) : mark.warn ? (
        <CircleAlert size={13} />
      ) : (
        <Check size={12} />
      )}
      {mark.label}
    </span>
  ) : null
}
export function Params84({ plan, pick, values, update, selectEntry, last, blocked, readOnly }) {
  const tests = plan.calls.find((c) => c.op.local && c.op.url?.endsWith('/state'))
  const cases = [
    ['EQ-0001', '정상'],
    ['EQ-0007', '이상'],
    ['EQ-EMPTY', '결과 없음'],
    ['EQ-FAIL', '호출 실패'],
  ]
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
          {plan.fields.length > 1 && <GroupTitle85 meta={plan.fields.length + '개'}>입력값</GroupTitle85>}
          {plan.fields.map((f) => {
            const v = values[f.id],
              change = (value) => update(f.id, value)
            const latest = priorValue84(f, last)
            const allowed = f.enum?.length ? f.enum : f.options?.map(optionValue)
            const examples =
              !readOnly && tests?.l.inputs.device?.input === f.id && !scopedInput84(f)
                ? cases.filter(([id]) => !allowed?.length || allowed.includes(id))
                : []
            return (
              <div className="field84" key={f.id}>
                <span className="line84">
                  <b>{f.name}</b>
                  {f.required && <small>필수</small>}
                </span>
                {scopedInput84(f) && f.type !== 'files' && !readOnly ? (
                  <span className="origin84">이 작업을 시작한 뒤 입력합니다.</span>
                ) : f.type === 'files' ? (
                  <span className="origin84">
                    {readOnly
                      ? '해당 작업에서 첨부 내역을 확인하세요.'
                      : '이 작업을 시작한 뒤 파일을 첨부하고 전송 여부를 결정합니다.'}
                  </span>
                ) : readOnly ? (
                  <strong className="fixed84">{emptyLabel84(v)}</strong>
                ) : f.columns ? (
                  <FileField inline84 field={f} value={v} change={change} tablePreview={() => {}} />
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
                {!!examples.length && (
                  <div className="examples84" role="group" aria-label="설비 조회 예시">
                    <span>예시</span>
                    {examples.map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={id === v}
                        disabled={blocked}
                        onClick={() => change(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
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
            <small>게시된 설정</small>
          </div>
          {plan.constants.map((f, i) => (
            <div className="line84 defined84" key={i}>
              <span>{f.name}</span>
              <strong>{emptyLabel84(f.value)}</strong>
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
              <b>{emptyLabel84(t.value)}</b>
            </div>
          ))}
        </div>
      )}
      {!plan.fields.length && !plan.constants.length && !plan.transfers.length && items.length > 0 && (
        <p className="neutral84">추가 입력 없이 조회할 수 있습니다.</p>
      )}
      {pick.kind !== 'all' && <RunSteps85 plan={plan} />}
    </>
  )
}
function DataRows84({ items, labels }) {
  const [more, expand] = useState(false)
  const keys = [...new Set(items.flatMap((item) => Object.keys(item.row)))]
  if (!items.length) return null
  if (!keys.length) return <small>설정에서 선택한 반환 항목이 없습니다.</small>
  if (items.length === 1)
    return (
      <dl className="dataList84">
        {keys.map((k) => (
          <div key={k}>
            <dt>{labels[k] || k}</dt>
            <dd
              className={
                items[0].row[k] == null || ['이상', '미기록', '경고'].includes(items[0].row[k])
                  ? 'attention84'
                  : ''
              }
            >
              {sensitive.test(k + ' ' + labels[k]) ? '숨김' : emptyLabel84(items[0].row[k])}
            </dd>
          </div>
        ))}
      </dl>
    )
  return (
    <>
      <div
        className="scrollTable84"
        tabIndex={0}
        role="region"
        aria-label={'조회 결과 ' + items.length + '건'}
      >
        <table>
          <thead>
            <tr>
              {keys.map((k) => (
                <th key={k}>{labels[k] || k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(more ? items : items.slice(0, 5)).map((item, i) => (
              <tr key={item.id || i}>
                {keys.map((k) => (
                  <td
                    key={k}
                    className={
                      item.row[k] == null || ['미기록', '이상'].includes(item.row[k]) ? 'attention84' : ''
                    }
                  >
                    {sensitive.test(k + ' ' + labels[k]) ? '숨김' : emptyLabel84(item.row[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length > 5 && (
        <button className="subtle84" type="button" onClick={() => expand(!more)}>
          {more ? '5건만 보기' : '전체 ' + items.length + '건 보기'}
          <ChevronDown size={14} />
        </button>
      )}
    </>
  )
}
export function SavedOutput84({ calls }) {
  return (
    <div className="saved84">
      {calls.map((c, i) => (
        <div key={i}>
          <b>
            {c.name} ·{' '}
            {issueLabel91(c.status)
              ? issueLabel91(c.status)
              : c.status === 'skipped'
                ? '호출 생략'
                : c.requests?.length > 1
                  ? '입력별 결과'
                  : c.count + '건'}
          </b>
          <>
            {c.requests?.length > 1 ? (
              <RequestRows87 call={c} />
            ) : (
              <>
                {c.requests?.length === 1 && (
                  <div className="sentHint87">보낸 값 · {requestLabel87(c, c.requests[0])}</div>
                )}
                {c.status === 'skipped' ? (
                  <p>전달할 값이 없어 호출하지 않았습니다.</p>
                ) : !c.count && !issueLabel91(c.status) ? (
                  <p>조건에 맞는 결과가 없습니다.</p>
                ) : (
                  <DataRows84 items={c.items} labels={c.fields} />
                )}
              </>
            )}
          </>
        </div>
      ))}
    </div>
  )
}
export function Calls84({ rows, def }) {
  const transfers = transfers85(rows, def)
  return rows.map((c, i) => {
    const first = c.requests[0]
    const inputs = Object.entries(first?.values || {})
    const fail = issueLabel91(c.status)
    const content =
      c.requests.length > 1 ? (
        <RequestRows87 call={c} compact />
      ) : (
        <>
          {inputs.length > 0 && (
            <div className="sent84">
              <small>보낸 값</small>
              {inputs.map(([k, v]) => (
                <span key={k}>
                  {c.input_labels[k] || k}{' '}
                  <b>{sensitive.test(k + ' ' + c.input_labels[k]) ? '숨김' : emptyLabel84(v)}</b>
                </span>
              ))}
            </div>
          )}
          {fail ? (
            <p className="problem84">
              {fail === '호출 실패'
                ? '조회에 실패했습니다. 입력값과 연결 상태를 확인하세요.'
                : '전체 응답을 확인하지 못했습니다. 실행 기록에서 처리 상태를 확인하세요.'}
            </p>
          ) : !c.count ? (
            <p className="neutral84">
              {c.status === 'skipped'
                ? '전달할 값이 없어 조회하지 않았습니다.'
                : '조건에 맞는 결과가 없습니다.'}
            </p>
          ) : (
            <DataRows84 items={c.items} labels={c.field_labels} />
          )}
          {c.received > c.count && (
            <small>
              받은 {c.received}건 중 {c.count}건을 선별했습니다.
            </small>
          )}
        </>
      )
    const summary = (
      <>
        <b>
          {rows.length > 1 && <span className="seqNum85">{i + 1}</span>}
          {c.name}
        </b>
        <span className={fail ? 'attention84' : ''}>
          {fail
            ? fail
            : c.status === 'skipped'
              ? '호출 생략'
              : (c.requests.length > 1 ? c.requests.length + '회 → ' : '') + c.count + '건'}
        </span>
      </>
    )
    const expanded = fail || !c.count || i === rows.length - 1
    return (
      <section
        key={c.key + '~' + c.id}
        className="receipt84"
        data-log-job={c.key}
        data-log-api={c.id}
        tabIndex={-1}
      >
        {expanded ? (
          <>
            <div className="line84 callTitle84">{summary}</div>
            {content}
          </>
        ) : (
          <details className="receiptFold85">
            <summary className="line84 callTitle84">
              {summary}
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            {content}
          </details>
        )}
        {transfers[i].map(({ field, values, dest }, k) => (
          <p key={k} className="rel84">
            <Link2 size={15} aria-hidden="true" />
            <Wire87 {...{ field, values, dest }} />
          </p>
        ))}
      </section>
    )
  })
}
function Receipt84({ packet, plan, unit }) {
  const { run: r, unit: u, trial, waiting, full } = packet
  const related = calls84(r).filter(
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
  const warning = packet.paused || incomplete || rows.some((c) => issueLabel91(c.status))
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
                  ? '시험 완료'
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
              ? '기록 안 함'
              : full
                ? '진행 중인 회차'
                : waiting || pending
                  ? '실제 수행 중'
                  : '실행 기록에 저장'}
          </span>
        </div>
        <small>
          {scopeLabel84[u.kind]} {full || packet.finishedWhole ? (trial ? '시험' : '수행') : '단독'} ·{' '}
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
      {previous.length > 0 && (
        <details className="fold84" open={waiting}>
          <summary>이미 실행한 API {previous.length}개 · 재호출 안 함</summary>
          <Calls84 rows={previous} def={r.definition} />
        </details>
      )}
      {rows.length > 0 && (
        <div className="results85">
          <GroupTitle85
            action={
              <ReviewButton91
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
          </GroupTitle85>
          <Calls84 rows={rows} def={r.definition} />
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
                {trial ? '시험에서 도달한 다음 작업입니다.' : '이 회차에서 이어서 수행할 수 있어요.'}
              </small>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export function Decision84({ packet, submit, busy, slot, drafts }) {
  const r = packet.run
  const d = decisions84(r)
  if (!d) return null
  if (!r.can_write || !r.jobs[d.node.id]?.can_decide)
    return <p className="hold84">이 작업은 판정 권한이 있는 담당자가 확인해야 합니다.</p>
  return (
    <DecisionFields84 key={r.id + d.node.id + r.revision} {...{ r, d, submit, busy, slot, drafts }} />
  )
}
function DecisionFields84({ r, d, submit, busy, slot, drafts }) {
  const { node, checks, held, needsNote } = d
  const draftKey = JSON.stringify([r.id, d.node.id, r.revision])
  const initial = drafts.current.get(draftKey)
  const [ids, check] = useState(initial?.ids ?? held?.check_ids ?? [])
  const [note, write] = useState(initial?.note ?? held?.note ?? '')
  const [verdict, choose] = useState(initial?.verdict ?? (node.route?.judge ? '' : 'completed'))
  useEffect(() => {
    drafts.current.set(draftKey, { ids, note, verdict })
    if (drafts.current.size > 6) drafts.current.delete(drafts.current.keys().next().value)
  }, [ids, note, verdict, draftKey])
  const unchecked = verdict === 'unchecked'
  const hold = verdict === 'unknown'
  const gap = !hold && !unchecked && checks.some((c) => !ids.includes(c.id))
  const required = unchecked || hold || needsNote
  const valid = verdict && !gap && (!required || note.trim())
  const options = node.route?.judge ? ['completed', 'action_required'] : []
  const ref = useRef()
  useLayoutEffect(() => {
    if (ref.current?.getClientRects().length) ref.current.focus({ preventScroll: true })
  }, [])
  return (
    <section className="decide84" aria-label="담당자 확인">
      <div className="line84">
        <b ref={ref} tabIndex={-1}>
          {node.name}
        </b>
        <span>담당자 확인</span>
      </div>
      {held && <p className="hold84">보류한 작업입니다. 남은 항목을 확인하고 판정하세요.</p>}
      <p>{node.instructions || node.confirmation_notes || node.completion?.rule}</p>
      {node.review_source?.field && <Assigned86 run={r} source={node.review_source} />}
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
                onChange={(e) => check(e.target.checked ? [...ids, c.id] : ids.filter((k) => k !== c.id))}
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
      {slot &&
        createPortal(
          <>
            {!valid && (
              <span className="reason86" aria-live="polite">
                {gap
                  ? '남은 확인 항목 ' + (checks.length - ids.length) + '개'
                  : !verdict
                    ? '판정을 선택하세요.'
                    : unchecked
                      ? '확인 불가 사유를 남기세요.'
                      : '메모를 남기세요.'}
              </span>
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
  const disabled = busy || !run.can_write || files.some((f) => f.required && !present84(items[f.id]))
  const sends = files.filter((f) => f.purpose === 'analysis')
  return (
    <fieldset className="form84 scopeFiles86" disabled={busy || !run.can_write}>
      <legend>{run.definition.nodes[key].name}</legend>
      {files.map((field) => (
        <JobInput
          key={field.id}
          inline84
          {...{ run, bridge, field, node, people, loadOptions }}
          values={items}
          change={(value) => set((prev) => editInput(files, prev, field.id, value))}
        />
      ))}
      {sends.length > 0 && (
        <div className="hold84">
          <b>원본 파일을 받을 API</b>
          {sends.map((f) => {
            const target = plan.calls.find((c) => c.key === key && c.l.id === f.source?.api_connection_id)
            return (
              <p key={f.id}>
                {items[f.id]?.map((v) => v.name).join(', ') || f.label} → {target?.title || plan.title} ·{' '}
                {target?.op?.url}
              </p>
            )
          })}
          <p>시험에서도 실제 파일이 전송됩니다. 내용을 확인한 뒤 진행하세요.</p>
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
              ? '파일 전송 및 분석'
              : files.every((f) => f.type === 'files')
                ? '첨부 확인'
                : '입력 확인 후 계속'}
          </button>,
          slot,
        )}
    </fieldset>
  )
}
import { useCapture96 } from './verify96/Published.jsx'
export function UnitPanel84({ proc, unit }) {
  const { record } = useWork()
  const { target, p, packet, send, put, live, showCurrent, busy } = unit
  const fallback = packet?.run?.unit84 && packet.run.version !== proc.version ? packet.run : null
  const selectedPlan = useMemo(
    () => (fallback ? openPlan84(fallback.definition, unit.ops) : p),
    [p, fallback, unit.ops],
  )
  const connected = live && live.version === proc.version && canJoin84(p, target, live)
  const linkedPlan = connected && (!packet || packet.full)
  const config = useMemo(
    () => plan84(selectedPlan, target, linkedPlan ? live : null),
    [target, linkedPlan ? live : null, selectedPlan],
  )
  const frozen = useRef(null)
  const plan = packet && frozen.current ? frozen.current : config
  const [values, set] = useState(() => ({ ...config.values, ...(packet?.run.inputs || {}) }))
  const [error, warn] = useState('')
  const [cancel, confirmCancel] = useState(false)
  const scroll = useRef(null)
  const head = useRef(null)
  const waitRef = useRef(null)
  const [decisionSlot, setDecisionSlot] = useState(null)
  const trial = !!packet?.trial
  const waiting = packet?.waiting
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
        : validate84(plan, values)
  const continuation = packet?.full && packet?.run.status === 'open'
  const editable = !packet || (!stopping && trial)
  const real = packet && !trial
  const resumeSame = packet?.run?.unit84 && packet.run.status === 'open'
  const enter = target.kind === 'stage' && !linkedPlan ? (entry) => unit.open({ ...target, entry }) : null
  function update(key, v) {
    if (!editable || busy) return
    if (packet) put(null)
    warn('')
    set((a) => ({ ...a, [key]: v }))
  }
  function reset() {
    put(null)
    warn('')
    confirmCancel(false)
    frozen.current = null
    if (linkedPlan) set({ ...config.values })
  }
  async function execute(test, action = {}) {
    if (busy) return
    warn('')
    const follow = !!(action.decision || action.cancel || action.resume || action.attach)
    const current = follow ? packet.run : connected ? live : null
    const args = {
      trial: test,
      from_live: !!(test && connected && !follow),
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
  const action = (obj) => execute(trial, obj)
  const headerTitle = plan.title
  const backTo = () => {
    if (!live) return
    showCurrent()
  }
  const capture96 = useCapture96(proc, unit, selectedPlan, target)
  if (capture96.panel) return capture96.panel
  return (
    <aside
      className="wb76 wb77 unitPanel84 inspector85 execution85"
      onClickCapture={unit.guardRunClick93}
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
      <SideHead85
        type={target.kind}
        tag={scopeLabel84[target.kind] + ' 실행'}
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
        <Target86 run={unit.motion.run} fields={plan.fields} values={values} trial={unit.motion.trial} />
      )}
      {!unit.motion && packet && (
        <Target86 run={packet.run} fields={plan.fields} values={values} trial={trial} />
      )}
      <div className="unitScroll84" ref={scroll}>
        {unit.motion && <Progress93 unit={unit} />}
        {!unit.motion && (
          <>
            {fallback && (
              <div className="hold84">
                이 수행은 {fallback.version}판 기준입니다. 왼쪽 흐름은 현재 게시된 {proc.version}판입니다.
              </div>
            )}
            {packet && (
              <Receipt84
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
            {capture96.button}
            {waiting && (
              <div ref={waitRef}>
                <Decision84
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
                <p>여기서 시험할 수 있어요. 실제 수행은 현재 순서에서 이어가세요.</p>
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
                <Params84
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
                <button
                  type="button"
                  disabled={busy}
                  className="submit84"
                  onClick={trial ? reset : unit.close}
                >
                  {trial ? '시험 종료' : '나중에 이어서'}
                </button>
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
        ) : real ? (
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
              ) : external ? (
                <>
                  <span className="edition85">시험도 실제 API에 요청합니다.</span>
                  <span>
                    {blocked
                      ? '실제 수행은 현재 순서에서 이어가세요.'
                      : connected
                        ? '실제 수행은 현재 회차에 반영합니다.'
                        : '실제 수행만 실행 기록에 남습니다.'}
                  </span>
                </>
              ) : blocked ? (
                '진행 중인 회차를 마친 뒤 단독 수행할 수 있어요.'
              ) : connected ? (
                '시험은 별도로 진행합니다. 실제 수행은 현재 회차에 반영합니다.'
              ) : (
                <>
                  <span className="edition85">
                    {{ job: '이 작업만', stage: '이 단계만', api: '이 API만' }[target.kind]} · 조회 및
                    확인
                  </span>
                  <span>실제 수행만 기록합니다.</span>
                </>
              )}
            </p>
            <div className="buttons84">
              <button
                type="button"
                className="submit84"
                disabled={!!invalid || busy}
                onClick={() => execute(true)}
              >
                <FlaskConical size={16} />
                {trial ? '다시 시험' : '시험 실행'}
              </button>
              <button
                type="button"
                className="submit84 blue84"
                disabled={!!invalid || !!blocked || busy}
                onClick={() => execute(false)}
              >
                <Play size={15} />
                실제 수행
              </button>
            </div>
          </>
        )}
      </footer>
    </aside>
  )
}
