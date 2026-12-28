import { reviewSources } from '../../domain/reviewRefs.js'
import { ArrowRightLeft } from 'lucide-react'
import {
  crossingWires,
  lineText,
  transferSourceLabel,
  outcomeLabels,
} from '../../domain/dataflow/wires.js'
import { RunStageButton, RunJobButton, RunApiButton, RunMark } from '../graph/RunButtons.jsx'
import { useEffect, useState, useRef } from 'react'
import {
  Braces,
  FileSpreadsheet,
  ShieldCheck,
  Play,
  PanelLeft,
  PanelRight,
  ChevronRight,
  Link2,
  Maximize2,
  Minimize2,
  Rows3,
  Square,
  GitBranch,
  ArrowRight,
  CornerDownRight,
  ChevronLeft,
  TriangleAlert,
  Eye,
  RotateCcw,
  Check,
  Ellipsis,
  Unlink,
  CheckCircle2,
} from 'lucide-react'
import { IconBtn, cls } from '../../shared/Controls.jsx'
import { TextBtn, Icon } from '../../shared/Parts.jsx'
// The published reader can be the first route. The authoring chunk is lazy.
import './paths.css'
import {
  jobOf,
  jobName,
  fieldsFor,
  STOP,
  grouped,
  commonContinuation,
  transfer,
  validatePolicy,
  graphReachable,
  stepsOut,
} from '../../domain/graph/routing.js'
const shortList = (xs, upto = 1) =>
  xs.length > upto ? xs[0] + ' 외 ' + (xs.length - 1) + '개' : xs.join(' · ')
const color = (e) =>
  e.kind === 'fail' ? 'fail' : e.kind === 'empty' ? 'noRows78' : e.kind === 'other' ? 'other' : 'success'
const issueFor = (p, k) => (p.published ? '' : validatePolicy(p, k))
const targetTitle = (p, to) => jobName(p, to)
function stageTitle(p, k, flow) {
  const f = jobOf(p, k)
  return String(f.stage).padStart(2, '0') + ' ' + flow.stages[f.stage - 1].name
}
function Heading({ p, k, flow, testStage, back, current, select, unit84 }) {
  const active = jobOf(p, current)?.stage || 1,
    reach = graphReachable(p)
  return (
    <div className="boardHead78">
      {back && (
        <button className="backHub78" type="button" onClick={back}>
          <ChevronLeft size={14} />
          전체 흐름
        </button>
      )}
      {back ? (
        <b>{stageTitle(p, k, flow)}</b>
      ) : (
        <div className="phases78">
          {flow.stages.map((s, i) => {
            const entry = s.steps.find((a) => reach.has(a.key)) || s.steps[0]
            return (
              <button
                disabled={!entry}
                key={i}
                type="button"
                onClick={(e) =>
                  entry &&
                  (unit84 ? unit84.open({ kind: 'stage', key: entry.key }, e) : select(entry.key))
                }
                title={unit84 ? s.name + ' · 단계 입력과 실행' : undefined}
                aria-description={unit84 ? i + 1 + '단계 입력과 실행' : undefined}
                aria-current={active === i + 1 ? 'step' : undefined}
              >
                {i > 0 && <ChevronRight size={14} />}
                <span>{String(i + 1).padStart(2, '0')}</span>
                {s.name}
                {unit84 && <span className="visuallyHidden">단계 실행</span>}
                {unit84 && (
                  <Play className="stageIcon84" size={11} strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>
            )
          })}
        </div>
      )}
      <i />
      {unit84 && <RunStageButton unit={unit84} k={current} />}
      {testStage && (
        <TextBtn className="stagePlay78" icon={Play} onClick={() => testStage(current)}>
          {active}단계 시험
        </TextBtn>
      )}
    </div>
  )
}
function Task({ ctx, k, hub = false, illuminated = false, dim = false, trail = false }) {
  const { p, flow, select, current, collapsed, testOne } = ctx
  const job = jobOf(p, k),
    it = flow.steps.find((t) => t.key === k)
  const manual = job.type === 'manual',
    file = job.type === 'input',
    isTable = job.type === 'table'
  const sym = it?.icon || (manual ? ShieldCheck : file || isTable ? FileSpreadsheet : Braces)
  const labels = fieldsFor(p, k).map((f) => f.label)
  const issue = issueFor(p, k)
  const unit = ctx.unit84
  const tap = (e) => {
    if (!unit) return select(k)
    if (linkedJob?.calls?.length && !job.restricted) return unit.inspectData(e, { job: k })
    return unit.open({ kind: 'job', key: k }, e)
  }
  const linkedJob = unit?.p?.byId?.get(k)
  const executedCalls = unit?.calls?.filter((c) => c.key === k) || []
  const finalFields =
    linkedJob?.calls?.length > 1 ? linkedJob.calls.at(-1).fields.map((f) => f.label) : labels
  const inputBrief = (() => {
    if (job.restricted || manual || file || isTable || !linkedJob) return ''
    const call = executedCalls[0]
    const values = call?.requests || []
    const keys = Object.keys(values[0]?.values || {})
    if (keys.length === 1) {
      const key = keys[0]
      const collected = values.map((r) => r.values[key])
      if (
        collected.every((v) => ['number', 'boolean', 'string'].includes(typeof v)) &&
        !/token|password|secret|api.?key|인증키|비밀번호/i.test(key)
      ) {
        const text = collected.join(', ')
        return (
          (call.input_labels?.[key] || key) +
          ' ' +
          (collected.length < 4 && text.length < 38 ? text : collected.length + '건')
        )
      }
    }
    const args = linkedJob.inputs.filter((a) => a.src.result?.job_id !== k)
    return args
      .map((a) => transferSourceLabel(a, unit.p))
      .slice(0, 2)
      .join(', ')
  })()
  const input = job.restricted
    ? '조회 권한 필요'
    : shortList(
        job.inputs.map((i) => (i.src.table ? '표 · ' + i.label : i.label)),
        3,
      ) || '입력 없음'
  const detail = manual
    ? job.node.instructions || job.node.completion?.rule || '결과 확인 및 의견 작성'
    : job.restricted
      ? '조회 권한 필요'
      : shortList(finalFields, hub || linkedJob?.calls?.length > 1 ? 4 : 2) ||
        (p.published ? '반환 항목 없음' : '')
  const iconBtn = (
    <IconBtn
      className="cardTest78"
      icon={testOne ? Play : ChevronRight}
      small
      label={job.no + (testOne ? ' 작업만 시험' : ' 작업 상세')}
      onClick={() => (testOne ? testOne(k) : select(k, 'detail'))}
    />
  )
  return (
    <div
      data-task={k}
      data-inspect-job={(!!unit?.io && unit.ioJob === k) || undefined}
      className={cls(
        'block78',
        unit && 'actionable84',
        unit?.target && unit.activeKey === k && 'activeBlock84',
        unit?.marks.has(k) && 'executed84',
        hub && 'hub78',
        manual && 'human78',
        k === current && 'selected78',
        illuminated && 'pulse78',
        dim && 'dim78',
        trail && 'trail78',
        issue && 'badBlock78',
      )}
    >
      <button
        type="button"
        onClick={tap}
        className="pickBlock78"
        aria-description={unit && linkedJob?.calls?.length ? '이 작업의 API 입출력 보기' : undefined}
        aria-current={k === current ? 'step' : undefined}
        title={jobName(p, k) + (p.published ? ' 선택' : ' 설정')}
      >
        <span className="blockTop78">
          <Icon
            icon={sym}
            small={!hub}
            tone={it?.tone || (manual ? 'human' : 'blue')}
            size={hub ? 19 : 16}
          />
          <span className="blockName78">
            <small>{job.no}</small>
            <b>{job.title}</b>
          </span>
          {unit?.marks.has(k) ? <RunMark unit={unit} k={k} /> : ctx.status?.(k)}
          {hub && !unit && (
            <span className="kind78">
              {manual ? '담당자' : file ? '파일' : isTable ? '결과표' : 'API'}
            </span>
          )}
        </span>
        {!collapsed && !(unit && linkedJob?.calls.length && !job.restricted && !issue) && (
          <span className={cls('blockInfo78', hub && 'bigger78')}>
            {((hub && job.type === 'api') || inputBrief) && (
              <span>
                <small>입력</small>
                <span>
                  {inputBrief || input}
                  {!executedCalls.length &&
                    job.inputs.length === 1 &&
                    job.inputs[0].src.constant != null && <em>{String(job.inputs[0].src.constant)}</em>}
                </span>
              </span>
            )}
            <span>
              {(hub || (!manual && !file && !isTable)) && (
                <small>{file ? '파일' : manual ? '확인' : '결과'}</small>
              )}
              <span>
                {issue ||
                  (unit && !job.restricted ? outcomeLabels(executedCalls, detail) : detail) ||
                  '결과 선택 필요'}
              </span>
            </span>
          </span>
        )}
      </button>
      {unit ? (
        <>
          <RunJobButton unit={unit} k={k} />
          <RunApiButton unit={unit} k={k} compact={collapsed} showLinks={ctx.links} />
        </>
      ) : (
        iconBtn
      )}
    </div>
  )
}
function Stop({ ctx, k, text = '여기서 종료', quiet = false }) {
  return (
    <button
      type="button"
      className={cls('stop78', quiet && 'quiet78')}
      onClick={() => ctx.select(k, 'path')}
      title={jobName(ctx.p, k) + (ctx.p.published ? '의 종료 조건 보기' : '의 종료 조건 설정')}
    >
      <Square size={12} fill="currentColor" />
      {text}
    </button>
  )
}
const multiTransfer = (v) => !v || v.total > 1
function DataLine({ ctx, k, to, usable, compact = false }) {
  const { p, links, select } = ctx
  if (!links || !usable || to === STOP) return null
  const fields = transfer(p, k, to),
    fallback = '별도 입력 사용'
  if (p.published && !fields.length) return null
  const edge = p.published
    ? jobOf(p, k).node.outcomes?.find((o) => o.to === to && o.transfers?.length)
    : null
  const displayedTransfer = lineText(ctx.unit84, k, to)
  const hint = edge?.transfers?.[0]?.hint
  const suffix = edge && multiTransfer(hint) ? ' · ' + (edge.onlyMatches ? '일치만' : '전체') : ''
  const visibleText =
    displayedTransfer || (fields.length ? shortList(fields, compact ? 1 : 2) + suffix : '전달 안 함')
  return (
    <button
      type="button"
      data-delivered={(ctx.unit84 && crossingWires(ctx.unit84, k, to).some((l) => l.sent)) || undefined}
      className={cls('field78', !fields.length && 'mutedTransfer78', compact && 'tinyField78')}
      aria-label={
        visibleText +
        ' · ' +
        jobName(p, k) +
        '에서 ' +
        jobName(p, to) +
        (p.published ? '로 전달 보기' : '로 전달 설정')
      }
      onClick={(e) => {
        const wires = crossingWires(ctx.unit84, k, to)
        const wire = wires.find((l) => l.sent) || (!ctx.unit84?.display && wires[0])
        if (ctx.unit84) {
          if (ctx.unit84.busy) return
          if (wire) return ctx.unit84.inspectLink(e, k, to, wire)
          const ref = wires[0]
          if (ref) return ctx.unit84.inspectData(e, { job: to, id: JSON.stringify([to, ref.receiverId]) })
          // A handoff to a person is not an API input. Preserve the route details
          // outside an execution, and never discard a pending decision to show them.
          if (!ctx.unit84.target) return select(k, 'data', { to })
          const handoff = reviewSources(jobOf(p, to)?.node).find((r) => r.job_id === k)
          const source = handoff?.job_id === k && handoff.connection_id
          return ctx.unit84.inspectData(
            e,
            source ? { job: k, id: JSON.stringify([k, source]) } : { job: k },
          )
        }
        select(k, 'data', { to })
      }}
      title={fields.length ? fields.join(' · ') + ' 전달' : fallback || '결과 전달 안 함'}
    >
      {fields.length ? <Link2 size={13} /> : <Unlink size={13} />}
      {visibleText}
    </button>
  )
}
function Arrows({ n, active }) {
  const set = n === 3 ? [0.18, 0.5, 0.82] : Array.from({ length: n }, (_, i) => (i + 0.5) / n)
  return (
    <div className="forkPipe78" aria-hidden="true">
      <svg height="100%" width="100%" viewBox="0 0 600 44" preserveAspectRatio="none">
        {set.map((x, i) => {
          const d = x * 600,
            sign = d < 300 ? 1 : -1
          return (
            <path
              key={i}
              stroke={active === i ? '#2c61da' : active != null ? '#d1dbeb' : '#98acc9'}
              strokeWidth={active === i ? 2.2 : 1.5}
              vectorEffect="non-scaling-stroke"
              fill="none"
              d={
                d === 300
                  ? 'M300 0 V44'
                  : 'M300 0 V20 H' + (d + sign * 11) + ' Q' + d + ' 20 ' + d + ' 31 V44'
              }
            />
          )
        })}
      </svg>
      <span className={cls('choicePin78', active != null && 'testedPin78')} />
    </div>
  )
}
function RouteLabel({ ctx, k, edge, active, merged = false }) {
  const IconEl =
    edge.kind === 'fail'
      ? TriangleAlert
      : edge.kind === 'empty'
        ? Ellipsis
        : edge.kind === 'ok'
          ? CheckCircle2
          : GitBranch
  return (
    <button
      type="button"
      onClick={() =>
        ctx.select(k, 'path', {
          to: edge.to,
          label: edge.text === '결과 없음 · 호출 실패' ? null : edge.text,
        })
      }
      className={cls('routeTag78', color(edge), active && 'hit78', merged && 'combined78')}
      title={edge.text + ' → ' + targetTitle(ctx.p, edge.to)}
      aria-label={
        edge.text + ' → ' + targetTitle(ctx.p, edge.to) + (ctx.p.published ? ' 조건 보기' : ' 조건 설정')
      }
    >
      {active ? <Check size={14} /> : <IconEl size={13} />}
      <span>{edge.text}</span>
    </button>
  )
}
function Caption({ ctx, k, g, choice }) {
  const errors = g.list.filter((e) => !['fail', 'empty'].includes(e.kind)).length === 0
  const compactBoth = errors && g.list.length === 2 && !choice
  return (
    <div className="forkLabel78">
      {compactBoth ? (
        <RouteLabel ctx={ctx} k={k} edge={{ kind: 'fail', text: '결과 없음 · 호출 실패', to: g.to }} />
      ) : (
        g.list.map((e, i) => (
          <RouteLabel key={e.id} ctx={ctx} k={k} edge={e} active={choice?.id === e.id} merged={i > 0} />
        ))
      )}
    </div>
  )
}
function Line({ ctx, k, to, ok = true, silent = false, condition, glow }) {
  return (
    <div className={cls('pipe78', glow && 'glow78', silent && 'shortPipe78')}>
      <i />
      {!silent && (
        <div className="pipeNote78">
          {condition && (
            <button type="button" onClick={() => ctx.select(k, 'path', { to })}>
              {condition}
            </button>
          )}
          <DataLine ctx={ctx} k={k} to={to} usable={ok} compact />
        </div>
      )}
    </div>
  )
}
function Tail({ ctx, k, depth = 0, glow = false }) {
  const { p, setHub, select } = ctx
  const j = jobOf(p, k),
    groups = grouped(p, k),
    branching = groups.some((g) => g.list.some((e) => e.kind === 'match' || e.kind === 'other')),
    manual = j.type === 'manual'
  if (!groups.length)
    return (
      <div className="endLine78">
        <Line ctx={ctx} k={k} to={STOP} silent />
        <Stop ctx={ctx} k={k} quiet text={manual ? '확인 후 종료' : '여기서 종료'} />
      </div>
    )
  const main = groups.find((g) => g.normal)
  const child = main?.to || STOP
  const more = groups.flatMap((g) => g.list).filter((e) => e.kind === 'fail' || e.kind === 'empty')
  const tailDetail = () => {
    setHub(k)
    select(k, p.published ? undefined : 'path')
  }
  if (depth >= 3 || branching || more.some((e) => e.to !== STOP)) {
    return (
      <div className="inspectTail78">
        <div className="miniPin78" />
        <button type="button" onClick={tailDetail}>
          <GitBranch size={15} />
          {depth >= 3
            ? '이어서 보기'
            : (branching ? '조건별 경로' : '성공·예외 경로') + ' ' + groups.length + '개'}
          <ChevronRight size={14} />
        </button>
        {child !== STOP && (
          <button type="button" className="afterPath78" onClick={tailDetail}>
            {main.list[0].text} → {jobName(p, child, true)}
          </button>
        )}
      </div>
    )
  }
  const reachable = glow && !issueFor(p, k)
  return (
    <div className="next78">
      <Line ctx={ctx} k={k} to={child} condition={main?.list[0]?.text} glow={reachable} />
      {child === STOP ? (
        <Stop ctx={ctx} k={k} />
      ) : ctx.merge === child ? null : ctx.rootTargets?.includes(child) ? (
        <button type="button" className="join78" onClick={() => select(child)}>
          <CornerDownRight size={15} />
          {jobName(p, child)} 합류
        </button>
      ) : (
        <>
          <Task ctx={ctx} k={child} illuminated={reachable} />
          <Tail ctx={ctx} k={child} depth={depth + 1} glow={reachable} />
        </>
      )}
      {!!more.length && !ctx.collapsed && (
        <button className="ifStop78" type="button" onClick={() => select(k, 'path')}>
          {j.no} 결과 없음·실패 시 종료
        </button>
      )}
    </div>
  )
}
function Fork({ ctx, k, groups, choice }) {
  const { p } = ctx
  const n = groups.length
  const merge = commonContinuation(p, groups)
  const branchCtx = merge ? { ...ctx, merge } : ctx
  if (!n)
    return (
      <div className="soloEnd78">
        <Line ctx={ctx} k={k} to={STOP} silent />
        <Stop ctx={ctx} k={k} />
        <p>
          {jobOf(p, k).type === 'api'
            ? '결과는 이 작업에서만 확인합니다.'
            : '연결된 후속 작업이 없습니다.'}
        </p>
      </div>
    )
  return (
    <div
      className={cls(
        'split78',
        'lanes' + n,
        n >= 4 && 'dense78',
        n > 4 && 'manyPaths',
        merge && 'hasMerge81',
      )}
    >
      <Arrows n={n} active={choice ? groups.findIndex((g) => g.to === choice.to) : null} />
      <div className="lanes78">
        {groups.map((g) => {
          const hit = choice?.to === g.to,
            end = g.to === STOP
          const data = g.normal && (!hit || !['fail', 'empty'].includes(choice?.id))
          return (
            <div
              className={cls('lane78', hit && 'hitLane78', choice && !hit && 'dormant78', end && 'out78')}
              key={g.to}
            >
              <div className="labelRow78">
                <Caption ctx={ctx} k={k} g={g} choice={choice} />
                <Line ctx={ctx} k={k} to={g.to} ok={data} glow={hit} />
              </div>
              <div className="destination78">
                {end ? (
                  <>
                    <Stop ctx={ctx} k={k} />
                    {!ctx.collapsed && <small>후속 작업 없음</small>}
                  </>
                ) : (
                  <>
                    <Task ctx={ctx} k={g.to} illuminated={hit} />
                    <Tail ctx={branchCtx} k={g.to} glow={hit} />
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {merge && (
        <div className="common81">
          <div className="mergeCaption81">{n}개 경로 합류</div>
          <Task ctx={ctx} k={merge} />
          <Tail ctx={ctx} k={merge} />
        </div>
      )}
    </div>
  )
}
function MapTest({ ctx, k, choice, scenario, setScenario }) {
  const { p, startScope } = ctx
  const edges = stepsOut(p, k)
  const samples = edges.map((e) => [
    e.id,
    e.rule?.op === 'eq' &&
    e.rule.field &&
    !edges.some((other) => other.id !== e.id && other.rule?.value === e.rule.value)
      ? String(e.rule.value)
      : e.text,
  ])
  const on = scenario && choice
  const issue = issueFor(p, k)
  return (
    <div className="quick78">
      <div className="quickLine78">
        <span>
          <Eye size={15} />
          경로 미리보기
        </span>
        <div className="quickOptions78" role="group" aria-label="조건별 경로 미리보기">
          {samples.map(([k, t]) => (
            <button
              type="button"
              key={k}
              disabled={!!issue}
              aria-pressed={k === scenario}
              onClick={() => setScenario(scenario === k ? '' : k)}
            >
              {t}
            </button>
          ))}
        </div>
        {on && <IconBtn label="모든 경로 보기" small icon={RotateCcw} onClick={() => setScenario('')} />}
      </div>
      {on && (
        <div className="quickResult78">
          <span>
            {jobOf(p, k).no} <ArrowRight size={13} />
            {jobName(p, choice.to)}
          </span>
          {startScope && (
            <TextBtn icon={Play} onClick={() => startScope('all', k, scenario)}>
              이 조건으로 시험
            </TextBtn>
          )}
        </div>
      )}
    </div>
  )
}
export function RouteCanvas(props) {
  const {
    p,
    current,
    select,
    left,
    right,
    focus,
    toggleLeft,
    toggleRight,
    toggleFocus,
    collapsed,
    compact,
    links,
    showLinks,
  } = props
  const root = p.steps[0].key
  const [pivot, setHub] = useState(root)
  const [scenario, setScenario] = useState('')
  const ref = useRef(null)
  const reachable = graphReachable(p)
  const k = !reachable.has(current) ? current : jobOf(p, pivot) ? pivot : root
  const isRoot = k === root,
    groups = grouped(p, k)
  const withPreview = groups.length > 1
  const ctx = { ...props, setHub, rootTargets: groups.map((g) => g.to) }
  const receipt = props.unit84?.marks.get(k)?.receipt
  const selectedRoute =
    withPreview && receipt && !receipt.incomplete
      ? stepsOut(p, k).find((e) =>
          receipt.via === 'match'
            ? e.id === 'match' + receipt.rule
            : e.kind === ({ next: 'ok', otherwise: 'other' }[receipt.via] || receipt.via),
        )
      : null
  const choice =
    withPreview && scenario && !issueFor(p, k)
      ? stepsOut(p, k).find((e) => e.id === scenario)
      : selectedRoute
  useEffect(() => {
    setScenario('')
  }, [props.unit84?.packet?.run?.revision, props.unit84?.packet?.run?.id, props.unit84?.revision])
  // The published graph is refreshed on a timer. Its destinations stay
  // fixed until Guide mounts a new publication. An edit can change them now.
  const draft = p.published ? null : p
  useEffect(() => {
    setScenario('')
  }, [k, draft])
  useEffect(() => {
    if (current === root || !reachable.has(current)) setHub(root)
    else if (ref.current && !ref.current.querySelector('[data-task="' + current + '"]')) setHub(current)
  }, [current, root, p])
  useEffect(() => {
    const wrap = ref.current
    const element = wrap?.querySelector('[data-task="' + current + '"]')
    if (!element || !wrap) return
    if (current === k) wrap.scrollTop = 0
    else if (
      element.getBoundingClientRect().bottom > wrap.getBoundingClientRect().bottom ||
      element.getBoundingClientRect().top < wrap.getBoundingClientRect().top
    )
      element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [k, current])
  // Keep the linked card inside the graph viewport without moving the inspector.
  const scope = props.unit84?.io
  useEffect(() => {
    const board = ref.current
    if (!board || !scope) return
    const call = props.unit84.ioCalls.find((c) => c.id === scope.id)
    const task = [...board.querySelectorAll('[data-task]')].find(
      (el) => el.dataset.task === (call?.jobKey || scope.job),
    )
    if (!task) return
    const active =
      call && [...task.querySelectorAll('[data-io-call]')].find((el) => el.dataset.ioCall === call.api)
    const fit = () => {
      const a = board.getBoundingClientRect()
      const target =
        active || (task.offsetHeight > a.height && task.querySelector('.graphCalls91')) || task
      const b = target.getBoundingClientRect()
      if (b.bottom > a.bottom || b.top < a.top)
        board.scrollTop += b.top - a.top - (b.height > a.height ? 8 : (a.height - b.height) / 2)
      if (b.right > a.right || b.left < a.left)
        board.scrollLeft += b.left - a.left - (a.width - b.width) / 2
    }
    const observer = new ResizeObserver(fit)
    observer.observe(board)
    observer.observe(task)
    return () => observer.disconnect()
  }, [k, current, scope])
  useEffect(() => {
    const board = ref.current
    if (!board || !withPreview) return
    if (!choice) {
      if (!scenario && current === root) board.scrollTop = 0
      return
    }
    const selected = board.querySelector('.hitLane78')
    if (!selected) return
    const rect = board.getBoundingClientRect(),
      lane = selected.getBoundingClientRect()
    if (lane.top < rect.top || lane.top > rect.bottom - 148) board.scrollTop += lane.top - rect.top - 19
    if (lane.left < rect.left || lane.right > rect.right)
      board.scrollLeft += lane.left + lane.width / 2 - rect.left - rect.width / 2
  }, [choice?.to, choice?.id, scenario, withPreview])
  const home = () => {
    setHub(root)
    select(root, p.published ? undefined : 'path')
  }
  const secondary = current !== k
  return (
    <section
      className={cls('canvas-area canvas77 branchBoard78', props.unit84 && 'quickGraph84')}
      aria-label="작업 흐름"
    >
      <div className="strip canvas-bar">
        {toggleLeft && (
          <IconBtn
            icon={PanelLeft}
            label={left ? '절차 구성 숨기기' : '절차 구성 열기'}
            onClick={toggleLeft}
          />
        )}
        <h2>작업 흐름</h2>
        <TextBtn className="muted77 editPath" onClick={props.edit}>
          {p.published ? 'API 연결' : '순서 편집'}
        </TextBtn>
        <div className="fill" />
        {props.unit84?.ioCalls?.length > 0 && (
          <button
            type="button"
            className="ioOpen90"
            aria-pressed={!!props.unit84.io}
            disabled={props.unit84.busy}
            onClick={(e) =>
              props.unit84.io ? props.unit84.hideInspection() : props.unit84.inspectData(e)
            }
          >
            <ArrowRightLeft size={15} aria-hidden />
            API 입출력
          </button>
        )}
        {props.unit84?.source89 && (
          <button
            type="button"
            className="backTool89"
            onClick={props.unit84.back}
            title={
              props.unit84.source89.name +
              (props.unit84.source89.tested ? ' · 시험 결과로 돌아가기' : ' · 도구로 돌아가기')
            }
          >
            <span>도구로 돌아가기</span>
          </button>
        )}
        <TextBtn className="muted77 compactBtn77" icon={Rows3} onClick={() => compact(!collapsed)}>
          {collapsed ? '자세히' : '간단히'}
        </TextBtn>
        <button
          type="button"
          role="switch"
          aria-checked={links}
          className={cls('show-links', links && 'on')}
          onClick={() => showLinks(!links)}
        >
          <Link2 size={15} />
          결과 연결
          <span className="mini-toggle">
            <i />
          </span>
        </button>
        {!right && !focus && <IconBtn label="작업 설정 열기" icon={PanelRight} onClick={toggleRight} />}
        <IconBtn
          className="focusBtn77"
          icon={focus ? Minimize2 : Maximize2}
          label={focus ? '작업 흐름 축소' : '작업 흐름 확대'}
          onClick={toggleFocus}
        />
      </div>
      <div ref={ref} className="canvas-scroll scroll" role="region" tabIndex={0} aria-label="실행 경로">
        <div
          className={cls('routeMap78', collapsed && 'compact78')}
          style={groups.length > 4 ? { '--lanes': groups.length } : undefined}
        >
          <Heading k={k} {...ctx} back={!isRoot ? home : null} />
          {!reachable.has(k) && (
            <p className="mapHint78">
              전체 절차에서 이 작업으로 연결되는 경로가 없습니다.
              {!p.published && ' 이 작업만 시험할 수 있습니다.'}
            </p>
          )}
          <div className="anchor78">
            <Task k={k} ctx={ctx} hub />
          </div>
          <Fork ctx={ctx} k={k} groups={groups} choice={choice} />
        </div>
      </div>
      {withPreview && !props.unit84?.packet && !props.unit84?.display?.example90 && (
        <MapTest ctx={ctx} k={k} choice={choice} scenario={scenario} setScenario={setScenario} />
      )}
      <div className="legend78">
        <span>
          <ArrowRight size={16} />
          실행 순서
        </span>
        <button type="button" onClick={() => select(k, 'path')}>
          <GitBranch size={14} />
          실행 조건
        </button>
        {links && (
          <button
            className="keyData78"
            type="button"
            onClick={() => select(k, 'data', { to: choice?.to || groups.find((g) => g.normal)?.to })}
          >
            <Link2 size={15} />
            데이터 전달
          </button>
        )}
        <div className="fill" />
        {!isRoot && <TextBtn onClick={home}>전체 흐름</TextBtn>}
        {isRoot && secondary && (
          <TextBtn className="legendFocus78" onClick={() => setHub(current)}>
            {jobOf(p, current).no} 경로 보기
          </TextBtn>
        )}
      </div>
    </section>
  )
}
