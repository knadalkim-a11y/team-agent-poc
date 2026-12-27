import { RunTarget } from '../../shared/RunTarget.jsx'
import { PanelHeading } from '../../shared/PanelSections.jsx'
import { useMemo } from 'react'
import { Play } from 'lucide-react'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import { availableJob, nextReadId, progressText } from '../../domain/graph/actions.js'
import { linksOf, makeKey } from '../../domain/connections/plan.js'
import { graphReachable, project } from '../../domain/graph/routing.js'
import { statusName } from '../../domain/graph/model.js'
import Board from '../graph/Board.jsx'
import { useFlow } from '../../shared/FlowContext.jsx'
import { Btn } from '../../shared/GraphControls.jsx'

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
  const last = run.path?.receipts?.at(-1)
  const active = run.path
    ? run.path.current || (last?.via === 'fail' && !last.to ? last.job_id : '')
    : flow.jobs.find(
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
    if (availableJob(run, node.id)) next[node.id] = nextReadId(job, linksOf(node), current)
    if (job.status === 'pending' && active !== node.id) {
      if (reachable && !reachable.has(node.id)) other.add(node.id)
      continue
    }
    const key =
      receipt?.via === 'match'
        ? 'match' + (receipt.rule - 1)
        : { next: 'ok', otherwise: 'other', empty: 'empty', fail: 'fail', end: 'end' }[receipt?.via]
    jobs[node.id] = {
      label:
        job.timeline?.at(-1)?.verdict === 'unchecked'
          ? job.timeline.at(-1).label
          : stale
            ? '재검토'
            : job.status === 'pending'
              ? '지금 할 작업'
              : job.status === 'waiting_confirmation'
                ? job.timeline?.at(-1)?.held
                  ? job.timeline.at(-1).label + ' · 보류'
                  : '확인 필요'
                : node.route?.judge && job.timeline?.length
                  ? job.timeline.at(-1).label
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
    summary: progressText(run.progress, other.size),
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

function Detail({ children, mode, selected, trace, onCurrent, run }) {
  const { openPanel, activeApi, f } = useFlow()
  const j = f.byJob[selected]
  const stage = mode === 'stage'
  const label = activeApi
    ? 'API 수행'
    : stage
      ? '단계 수행'
      : trace.active === selected
        ? '현재 작업'
        : '작업 상세'
  return (
    <aside className="inspector79 liveDetail81 inspector85" aria-label="선택한 작업">
      <PanelHeading
        type={activeApi ? 'api' : stage ? 'stage' : 'job'}
        tag={label}
        title={activeApi?.title || (j ? j.no + ' ' + j.job.title : '작업 상세')}
        meta={j ? (activeApi ? j.no + ' ' + j.job.title : j.stage.title) : ''}
        close={() => openPanel(false)}
        closeLabel="작업 상세 닫기"
        actions={
          trace.active &&
          trace.active !== selected && (
            <Btn onClick={onCurrent} kind="outline">
              현재 작업
            </Btn>
          )
        }
      />
      <RunTarget run={run} />
      <div className="aBody workDetail81">{children}</div>
    </aside>
  )
}

export function RunMap({
  run,
  flow,
  alternateContent,
  pending,
  offline,
  focus,
  pick,
  selected,
  children,
  request,
}) {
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
        readingView={!!alternateContent}
        locked
        trial={trace}
        issues={[]}
        guard={(go) => {
          if (!pending) go()
        }}
        toolbar={<></>}
        live={{ controls: (props) => <Launch {...props} run={run} trace={trace} busy={pending} /> }}
      >
        {alternateContent || (
          <Detail
            run={run}
            mode={focus.mode}
            selected={selected}
            trace={trace}
            onCurrent={() => pick(trace.active)}
          >
            {children}
          </Detail>
        )}
      </Board>
    </div>
  )
}
