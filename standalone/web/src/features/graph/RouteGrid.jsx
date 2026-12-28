import { Fragment } from 'react'
import { GitMerge, GitBranch, Check, Plus, Link2, ArrowDown, CircleStop } from 'lucide-react'
import { incomingJobs, jobTitle } from '../../domain/graph/editor.js'
import { useFlow } from '../../shared/FlowContext.jsx'
import { DataTransfer } from './Details.jsx'
import { Port } from './Wires.jsx'

const chosen = (trace, from, edges) => !!edges?.some((e) => trace?.jobs[from.id]?.key === e.id)
const on = (v) => (v ? ' reached97' : '')
const shape = (v) => (v ? ' routed97' : '')
function optionLabel(e, short) {
  if (short && e.text.startsWith('가동 상태 = ')) return e.text.slice('가동 상태 = '.length)
  return e.text
}
function exitHint(f, job, e) {
  const next = f.byJob[e.to]
  return (
    f.byJob[job.id].no +
    ' ' +
    jobTitle(job) +
    ' · ' +
    e.text +
    ' → ' +
    (next ? next.no + ' ' + jobTitle(next.job) : '여기서 종료')
  )
}

function Choice({ job, edges, flow, short = false, chip = '', label, trace, compare }) {
  const marked = chosen(trace, job, edges)
  const { select, publishedView, trial, f } = flow
  const edit = !compare && !publishedView && !trial
  const edge = edges.find((e) => e.id === trace?.jobs[job.id]?.key) || edges[0]
  const end = edges.every((e) => !e.to)
  const preview = { 'data-route-from': job.id, 'data-route-to': edge.to || '' }
  const activate = (e) =>
    select(job.id, publishedView ? 'path' : trial ? 'main' : 'route', publishedView ? e : undefined)
  const cls = 'condition97 ' + chip + (marked ? ' selected97' : '') + (end ? ' terminal97' : '')
  const single = edges.length === 1
  const title = edges.map((e) => exitHint(f, job, e)).join('\n')
  const procedure = flow.publishedView?.proc || flow.procedure
  const isOriginalInspection =
    procedure?.alias === 'inspection' && procedure?.version === 1 && job.id === 'lookup'
  const display = (e) =>
    isOriginalInspection && e.kind === 'other' ? '정상 등 그 외 결과' : optionLabel(e, short)
  const options = edges.map(display)
  const visible = marked && compare && !end ? [display(edge)] : options
  const body = (
    <>
      {end ? (
        <CircleStop size={13} strokeWidth={2} aria-hidden />
      ) : (
        marked && <Check size={13} strokeWidth={2.7} aria-hidden />
      )}
      <span>
        {label ||
          visible.map((t, i) => (
            <Fragment key={edges[i].id}>
              {i > 0 && <span className="dot97"> · </span>}
              <span
                className={
                  (visible.length === 1 && marked) || trace?.jobs[job.id]?.key === edges[i].id
                    ? 'exact97'
                    : undefined
                }
              >
                {t}
              </span>
            </Fragment>
          ))}
      </span>
    </>
  )
  if (compare)
    return (
      <span className={cls} title={title} {...preview}>
        {body}
      </span>
    )
  if (publishedView && !single && !end)
    return (
      <span
        className={cls + ' choiceGroup97'}
        {...preview}
        role="group"
        aria-label={f.byJob[edge.to]?.no + ' ' + f.byJob[edge.to]?.job.title + ' 조건'}
      >
        {edges.map((e, i) => (
          <Fragment key={e.id}>
            {i > 0 && (
              <span className="dot97" aria-hidden>
                ·
              </span>
            )}
            <button
              className={e.id === trace?.jobs[job.id]?.key ? 'ruleHit97' : ''}
              title={exitHint(f, job, e)}
              aria-label={exitHint(f, job, e)}
              onClick={() => activate(e)}
            >
              {e.id === trace?.jobs[job.id]?.key && <Check size={12} aria-hidden />}
              {options[i]}
            </button>
          </Fragment>
        ))}
      </span>
    )
  if (edit && !single)
    return (
      <div className="editChoices97" {...preview}>
        {edges.map((e) => (
          <span className={cls} key={e.id}>
            <button title={exitHint(f, job, e)} onClick={() => activate(e)}>
              {optionLabel(e, short)}
              {end ? ' 시 종료' : ''}
            </button>
            <Port job={job} exit={e} />
          </span>
        ))}
      </div>
    )
  return (
    <span className={cls} {...preview}>
      <button
        className="chooseEdge97"
        aria-label={title.replace(/\n/g, ' · ')}
        title={title}
        onClick={() => activate(edge)}
      >
        {body}
      </button>
      {edit && <Port job={job} exit={edge} />}
    </span>
  )
}

function Meeting({ job, flow, trace, compare, inner = false }) {
  const { f, select, publishedView, trial } = flow
  const sources = incomingJobs(job)
  const from = sources.find((k) => trace?.jobs[k]?.to === job.id)
  const caption =
    sources.map((id) => f.byJob[id].no).join(' · ') +
    ' 중 한 경로를 거쳐 ' +
    f.byJob[job.id].no +
    ' 작업을 한 번 실행'
  const content = (
    <>
      <GitMerge size={14} aria-hidden />
      <strong>{sources.length}개 경로 합류</strong>
      {!inner && <span>{from ? f.byJob[from].no + '에서 연결' : '한 번만 실행'}</span>}
    </>
  )
  const className = 'join97' + on(from) + (inner ? ' smallJoin97' : '')
  return compare ? (
    <span className={className} title={caption}>
      {content}
    </span>
  ) : (
    <button
      type="button"
      className={className}
      aria-label={caption}
      title={caption}
      onClick={() => select(job.id, publishedView ? 'join' : trial ? 'main' : 'join')}
    >
      {content}
    </button>
  )
}

function Stamp({ source, to, flow, compare }) {
  const refs = source.step.outgoing?.filter((d) => d.to === to.id) || []
  if (!refs.length || compare) return null
  const first = refs[0]
  const go = () => flow.select(JSON.stringify([first.to, first.link.id]))
  if (flow.publishedView || flow.trial?.scenarioCheck)
    return (
      <DataTransfer
        styleName="valueBadge81 carry97"
        from={source.id}
        to={to.id}
        amount={refs.length}
        field={first.field}
        onFallback={go}
      />
    )
  return (
    <button className="valueBadge81 carry97" onClick={go}>
      <Link2 size={12} />
      {first.field}
      {refs.length > 1 ? ' 외 ' + (refs.length - 1) : ''}
    </button>
  )
}

// Each lane is a possible route. The line continues only through the task shown in that lane.
function Tail({ job, flow, trace, compare }) {
  const edge = job.exits[0],
    stops = job.exits.slice(1).filter((e) => !e.to)
  const label = job.apis.length ? (stops.length ? '조회 성공' : '완료 후') : '확인 후'
  const edit = !compare && !flow.trial && !flow.publishedView
  return (
    <div className={'tail97' + on(chosen(trace, job, [edge]))}>
      {!!stops.length && (
        <div className="offramp97" data-stop97={job.id}>
          <Choice
            job={job}
            edges={stops}
            label={stops.map((x) => (x.kind === 'empty' ? '0건' : '실패')).join('·') + ' 시 종료'}
            flow={flow}
            trace={trace}
            compare={compare}
          />
        </div>
      )}
      <div className="tailActions97">
        <Choice
          job={job}
          edges={[edge]}
          label={label}
          chip="pass97"
          flow={flow}
          trace={trace}
          compare={compare}
        />
        {edit && (
          <button
            type="button"
            className="add97"
            aria-label={flow.f.byJob[job.id].no + ' 바로 다음에 작업 추가'}
            onClick={() => flow.addJob(job.step.node.parent, job.id)}
          >
            <Plus size={13} />
          </button>
        )}
      </div>
    </div>
  )
}

function DecisionNode({ job, flow, compare, trace, renderJob, tone }) {
  const active = trace?.jobs[job.id]
  return <div className={'branchBody81 nodeCell97' + on(active) + shape(tone)}>{renderJob(job)}</div>
}

export function InteractiveRoutes(props) {
  const flow = useFlow()
  return <RouteGrid {...props} flow={flow} trace={flow.trial} />
}

export function RouteGrid({ layout, renderJob, flow, trace, compare = false }) {
  const { lanes, source, join, groups, work, review, second } = layout
  const nested = layout.kind === 'nested'
  const shared = { flow, trace, compare }
  const selected = groups.findIndex((g) => chosen(trace, source, g))
  const cells = lanes.length
  const columns = 'repeat(' + cells + ', minmax(0,1fr))'
  const track = (i) => ({ gridColumn: i + 1 })
  const viaReview = nested && chosen(trace, review, second[0])
  const immediate = nested && chosen(trace, review, second[1])
  const workPath = nested && (viaReview || selected === 1)
  const short = source.exits.some((e) => e.text.startsWith('가동 상태 = '))
  const hasOutcome = !!trace?.jobs[source.id]?.key
  return (
    <div
      className={
        'routeGrid97 ' +
        (nested ? 'nest97' : 'even97') +
        (compare ? ' compareFlow97' : '') +
        (hasOutcome ? ' tracing97' : '')
      }
      data-lanes={cells}
      data-join={join.id}
      data-choice={source.id}
      style={{ gridTemplateColumns: columns }}
    >
      <div className="forkLine97" aria-hidden="true" />
      {lanes.map((lane, i) => (
        <div
          key={i}
          className={'routeTop97' + on(i === selected) + shape(selected >= 0 && i !== selected)}
          style={track(i)}
        >
          <Choice
            job={source}
            edges={lane.edges}
            chip={lane.edges.some((e) => e.id === 'empty' || e.id === 'fail') ? 'exception97' : 'rule97'}
            short={short}
            {...shared}
          />
          {lane.jobs.length > 0 && (
            <Stamp source={source} to={lane.jobs[0]} flow={flow} compare={compare} />
          )}
        </div>
      ))}
      {nested ? (
        <Fragment>
          <div className={'firstNode97' + on(selected === 0)}>
            <DecisionNode job={review} {...shared} renderJob={renderJob} tone={selected > 0} />
            <div className="judgment97">
              <GitBranch size={13} />
              {review.route.judge ? '담당자 판정' : '결과에 따라'}
            </div>
          </div>
          <div className={'down97 bypass97' + on(selected === 2)}>
            <span>
              <ArrowDown size={14} aria-hidden />
              {flow.f.byJob[join.id].no}로 바로 이동
            </span>
          </div>
          <div className={'bend97' + on(viaReview)}>
            <div className="bridge97">
              <Choice job={review} edges={second[0]} short={true} chip="rule97" {...shared} />
            </div>
          </div>
          <div className={'down97 direct97' + on(immediate)}>
            <Choice job={review} edges={second[1]} short={true} chip="rule97" {...shared} />
          </div>
          <div className={'mid97' + on(workPath)}>
            <Meeting job={work} {...shared} inner />
          </div>
          <div className="secondNode97">
            <DecisionNode
              job={work}
              {...shared}
              renderJob={renderJob}
              tone={selected === 2 || immediate}
            />
            <Tail job={work} {...shared} />
          </div>
        </Fragment>
      ) : (
        lanes.map(({ jobs: [job] }, i) => (
          <div
            className="parallel97"
            key={job.id}
            data-last97={i === cells - 1 || undefined}
            data-stagger97={
              (i === cells - 1 && lanes[i - 1].jobs[0].exits.some((e) => !e.to)) || undefined
            }
            style={track(i)}
          >
            <DecisionNode
              job={job}
              {...shared}
              renderJob={renderJob}
              tone={selected >= 0 && selected !== i}
            />
            <Tail job={job} {...shared} />
          </div>
        ))
      )}
      <div className="mergeLine97" aria-hidden="true" />
      <div className="merge97">
        <Meeting job={join} {...shared} />
      </div>
    </div>
  )
}
