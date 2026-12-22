import { useMemo } from 'react'
import { ChevronDown, PanelRightClose, Play } from 'lucide-react'
import { useWork } from '../shared.jsx'
import { availableJob, progressText } from '../actions.js'
import { linksOf, makeKey } from '../connections/plan.js'
import { graphReachable, project } from '../workbench/paths.js'
import { statusName } from '../model.js'
import Board from './Board.jsx'
import { useFlow } from './Context.jsx'
import { Btn } from './parts.jsx'

// Use server receipts only. Conditions are never run a second time in the browser.
export function traceRun(run, flow, p) {
  const receipts = new Map((run.path?.receipts || []).map((r) => [r.job_id, r]))
  const attempts = new Map(run.attempts.map((a) => [a.id, a]))
  const outside = new Set(run.trial_scope?.outside || [])
  const jobs = Object.create(null)
  const answers = Object.create(null)
  const skipped = new Set()
  const scope = new Set()
  const next = Object.create(null)
  const active =
    run.path?.current ??
    flow.jobs.find(
      ({ node }) =>
        availableJob(run, node.id) && !['completed', 'excluded'].includes(run.jobs[node.id].status),
    )?.node.id
  // Later alternatives stay pending on the server until a join is reached.
  // Distinguish them from upcoming work without changing any execution state.
  const reachable = run.path?.current ? graphReachable(p, run.path.current) : null
  const other = new Set()
  for (const { node } of flow.jobs) {
    const job = run.jobs[node.id]
    if (!job || outside.has(node.id)) continue
    scope.add(node.id)
    if (job.status === 'excluded') {
      skipped.add(node.id)
      continue
    }
    const receipt = receipts.get(node.id)
    const current = attempts.get(job.current_attempt)
    const stale = job.result_stale || job.status === 'review_required'
    const pending = job.status === 'api_pending'
    if (!stale && !current?.evidence_access) {
      for (const row of current?.result?.connections || []) {
        answers[makeKey(node.id, row.id)] = {
          label:
            row.status === 'skipped'
              ? '입력 0건'
              : row.status === 'succeeded'
                ? row.count + '건'
                : statusName(row.status),
          failed: ['failed', 'unknown'].includes(row.status),
        }
      }
    }
    if (job.can_execute && !stale && availableJob(run, node.id))
      next[node.id] = pending
        ? current?.result?.next_connection_id
        : job.status === 'pending'
          ? linksOf(node)[0]?.id
          : ''
    if (job.status === 'pending' && active !== node.id) {
      if (reachable && !reachable.has(node.id)) other.add(node.id)
      continue
    }
    const key =
      receipt?.via === 'match'
        ? 'match' + (receipt.rule - 1)
        : { next: 'ok', otherwise: 'other', empty: 'empty', fail: 'fail', end: 'end' }[receipt?.via]
    jobs[node.id] = {
      label: stale
        ? '재검토'
        : job.status === 'pending'
          ? '지금 할 작업'
          : job.status === 'waiting_confirmation'
            ? '확인 필요'
            : statusName(job.status),
      pending: job.status !== 'completed',
      failed: ['failed', 'unknown', 'blocked'].includes(job.status),
      key,
      to: receipt?.to,
    }
  }
  return {
    jobs,
    answers,
    active,
    next,
    skipped,
    other,
    scope,
    status: 'live',
    summary: progressText(run.progress),
  }
}

function Launch({ kind, job, api, title, run, trace, busy }) {
  const { f, select } = useFlow()
  const isStage = kind === 'stage'
  const key = isStage ? trace.active : job
  if (isStage && (!key || f.byJob[key]?.stage.id !== f.byJob[job]?.stage.id)) return null
  const row = run.jobs[key]
  if (!run.can_write || !row?.can_execute || !availableJob(run, key) || key !== trace.active) return null
  if (kind === 'api' && trace.next[key] !== api) return null
  if (kind !== 'api' && !['pending', 'api_pending', 'review_required'].includes(row.status)) return null
  const human = !f.byJob[key]?.job.apis.length
  const action = human
    ? '담당자 확인 열기'
    : { stage: '이 단계만 수행', job: '이 작업만 수행', api: '이 API만 조회' }[kind]
  const label = title + ' · ' + action
  return (
    <button
      className={'play81 ' + kind + '81'}
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={() => select(api ? makeKey(job, api) : key, kind)}
    >
      <Play size={api ? 13 : 15} />
    </button>
  )
}

function Detail({ children, mode, selected, trace, onCurrent }) {
  const { openPanel, phone, activeApi } = useFlow()
  const label = activeApi ? activeApi.title : mode === 'stage' ? '이 단계만 수행' : '작업 상세'
  return (
    <aside className="inspector79 liveDetail81" aria-label="선택한 작업">
      <div className="liveHead81">
        <b title={label}>{label}</b>
        {trace.active && trace.active !== selected && (
          <Btn onClick={onCurrent} kind="outline">
            현재 작업
          </Btn>
        )}
        <Btn
          icon={phone ? ChevronDown : PanelRightClose}
          label="작업 상세 닫기"
          onClick={() => openPanel(false)}
        />
      </div>
      <div className="aBody workDetail81">{children}</div>
    </aside>
  )
}

export function RunMap({ run, flow, pending, offline, focus, pick, selected, children, request }) {
  const { data } = useWork()
  const p = useMemo(() => project(flow, [...data.contracts.values()]), [flow, data.contracts])
  const trace = useMemo(() => traceRun(run, flow, p), [run, flow, p])
  const choose = (key, link, page) => {
    const step = p.byId.get(key)
    const target =
      step?.key ||
      (
        p.stages.find((s) => s.key === key)?.steps.find((s) => s.key === trace.active) ||
        p.stages.find((s) => s.key === key)?.steps[0]
      )?.key ||
      trace.active ||
      selected
    pick(target, '', { api: link, mode: page === 'stage' ? 'stage' : link ? 'api' : 'job' })
  }
  return (
    <div className="liveBoard81" inert={offline}>
      <Board
        {...{ p, def: run.definition, selected, linkId: focus.api, request, choose }}
        supported
        locked
        trial={trace}
        issues={[]}
        guard={(go) => {
          if (!pending) go()
        }}
        toolbar={<></>}
        live={{ controls: (props) => <Launch {...props} run={run} trace={trace} busy={pending} /> }}
      >
        <Detail mode={focus.mode} selected={selected} trace={trace} onCurrent={() => pick(trace.active)}>
          {children}
        </Detail>
      </Board>
    </div>
  )
}
