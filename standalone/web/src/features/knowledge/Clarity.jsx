import { reviewSources, apiRef, fromCall, describes } from '../../domain/reviewRefs.js'
import { graphChecks } from '../../domain/graph/actions.js'
import { useState, useEffect, useRef, useMemo } from 'react'
import {
  Check,
  CheckCircle2,
  ChevronRight,
  CornerDownRight,
  GitBranch,
  GitMerge,
  Link2,
  ListFilter,
  UserRoundCheck,
  ScanEye,
  Layers3,
  Search,
  ArrowRight,
  Info,
} from 'lucide-react'
import {
  pathBadge,
  countHint,
  planForRun,
  routedUsage,
  buildTransfer,
} from '../../domain/graph/impact.js'
import { stepsOut, jobName, project } from '../../domain/graph/routing.js'
import { date } from '../../domain/graph/model.js'

import Network from './Network.jsx'

export function HandoffReview({ flow, ops }) {
  const p = project(flow, ops)
  const [id, change] = useState(p.steps[0]?.key)
  const step = p.byId.get(id) || p.steps[0]
  if (!step) return null
  const n = step.node
  const incomplete = p.steps.filter(
    (s) =>
      (!s.calls.length || s.node.human_confirmation !== false) &&
      !s.node.completion?.rule?.trim() &&
      !graphChecks(s.node).length,
  )
  const links = stepsOut(p, id)
  const branches = p.steps.filter((s) => s.node.route?.mode === 'branch')
  const matches = links.flatMap((e) => buildTransfer(p, step, e))
  return (
    <section className="handoff82">
      <h4>
        <ScanEye size={16} />
        동료가 볼 내용
      </h4>
      <select
        aria-label="게시 전 작업 미리보기"
        value={step.key}
        onChange={(e) => change(e.target.value)}
      >
        {p.steps.map((s) => (
          <option key={s.key} value={s.key}>
            {s.no} {s.title}
          </option>
        ))}
      </select>
      <p>{n.instructions?.trim() || '수행 내용은 작업 이름으로 안내합니다.'}</p>
      {n.completion?.rule && (
        <p className="criterion82">
          <CheckCircle2 size={15} />
          <span>완료 기준 · {n.completion.rule}</span>
        </p>
      )}
      {graphChecks(n).map((i) => (
        <small key={i.id}>· {i.name}</small>
      ))}
      {!!step.calls.length && (
        <div className="preApi82">
          <Link2 size={14} />
          {step.calls.map((c) => c.title).join(' → ')}
        </div>
      )}
      <div className="prePaths82">
        {links.length ? (
          links.map((e) => (
            <button type="button" key={e.id} disabled={!e.to} onClick={() => change(e.to)}>
              <b>{e.text}</b>
              <ArrowRight size={13} />
              <span>{jobName(p, e.to)}</span>
            </button>
          ))
        ) : (
          <span>이 작업에서 종료합니다.</span>
        )}
      </div>
      {matches
        .filter((m) => m.hint?.total > 1)
        .map((m, i) => (
          <p className="planExample82" key={i}>
            {m.title} · {m.hint ? '예시 ' + countHint(m.hint) : m.scope}
          </p>
        ))}
      {branches.length > 0 && (
        <button
          className="text82"
          type="button"
          onClick={() => change(branches.find((b) => b.index > step.index)?.key || branches[0].key)}
        >
          <GitBranch size={14} /> 분기 {branches.length}곳 살펴보기
        </button>
      )}
      {incomplete.length > 0 && (
        <button
          className="prompt82"
          type="button"
          onClick={() => change(incomplete.find((b) => b.index > step.index)?.key || incomplete[0].key)}
        >
          <Info size={16} />
          <span>완료 기준이 없는 작업 {incomplete.length}개 · 기준 없이도 게시할 수 있습니다.</span>
        </button>
      )}
    </section>
  )
}

export function PathContext({ proc, job, selected, pick }) {
  if (!selected || !job) return null
  const destination = proc.byId.get(selected.to)
  const routes = (job.outcomes || []).filter(
    (o) => o.to === selected.to && (!selected.label || o.caption === selected.label),
  )
  const outgoing = job.targets.filter((x) => x.to === destination)
  const plan = routes.flatMap((o) => o.transfers || [])
  const sent = reviewSources(destination).filter((r) => r.job_id === job.id)
  const data = selected.pane === 'data'
  const Symbol = data ? Link2 : GitBranch
  return (
    <div
      className={'context82 ' + (data ? 'data' : 'reason')}
      role="region"
      aria-label={data ? '선택한 결과 전달' : '선택한 실행 조건'}
    >
      <b>
        <Symbol size={16} />
        {data
          ? '이 경로로 전달되는 값'
          : routes.map(pathBadge).join(' · ') || selected.label || '실행 조건'}
      </b>
      <div className="pathDetail82">
        {data ? (
          <>
            {sent.map((handed) => {
              const sourceApi = (job.uses || [job]).find(
                (x) => x.api?.connection_id === handed.connection_id,
              )?.op?.name
              return (
                <p className="outcome86" key={apiRef(handed)}>
                  {sourceApi && <small>{sourceApi}에서 받은 값</small>}
                  <strong>{handed.label || '조회 결과'}</strong> · {destination?.name} 담당자에게 표시
                  {handed.whenMissing && (
                    <small className="explain86">
                      {handed.whenMissing === 'note'
                        ? '결과가 없으면 확인 메모를 작성합니다.'
                        : '결과가 있는 경로에서만 표시합니다.'}
                    </small>
                  )}
                </p>
              )
            })}
            {!outgoing.length && !sent.length && (
              <p>앞 작업의 조회 결과를 보내지 않고 다음 작업으로 이동합니다.</p>
            )}
            {outgoing.map((e, i) => (
              <div key={i}>
                <span>
                  {e.sourceCall?.op?.name || job.name} ·{' '}
                  <strong>{e.origin.label || e.origin.path}</strong>
                </span>
                <ArrowRight size={15} />
                <span>
                  {e.targetCall?.op?.name || destination?.name} · {e.dest.label || e.dest.name}
                </span>
              </div>
            ))}
          </>
        ) : (
          <p>
            {routes.some((o) => o.judge)
              ? '담당자가 이 판정을 선택하면'
              : routes.some((o) => o.via === 'fail')
                ? routes.some((o) => o.via === 'empty')
                  ? '결과가 없거나 조회에 실패하면'
                  : '조회에 실패하면'
                : routes.some((o) => o.via === 'empty')
                  ? '결과가 비어 있으면'
                  : routes.some((o) => o.via === 'otherwise')
                    ? '앞 조건에 일치하지 않으면'
                    : '이 조건을 만족하면'}{' '}
            {destination ? '아래 작업으로 진행합니다.' : '여기서 마칩니다.'}
          </p>
        )}
      </div>
      {plan
        .filter((m) => m.hint?.total > 1)
        .map((m, i) => (
          <p key={i} className="planExample82">
            {m.hint ? '예시 · ' + countHint(m.hint) : m.scope}
          </p>
        ))}
      {destination && (
        <button type="button" onClick={() => pick(destination)}>
          {destination.no} {destination.name}
          <ChevronRight size={15} />
        </button>
      )}
    </div>
  )
}

export function UsageLabels({ call, path, proc }) {
  const { match, filter, uses } = routedUsage(call, path)
  const reviews =
    proc?.jobs?.filter((j) => {
      const r = fromCall(j, call.ownerId || call.id, call.api.connection_id)
      return r && describes(r, path)
    }) || []
  return (
    <>
      {match.length > 0 && (
        <span className="fieldUse82 decide">
          <GitBranch size={14} />
          분기 판단 · {match.map(pathBadge).join(' / ')}
        </span>
      )}
      {filter && (
        <span className="fieldUse82">
          <ListFilter size={14} />
          조회 결과 선별
        </span>
      )}
      {reviews.map((j) => (
        <span key={j.id} className="fieldUse82">
          <UserRoundCheck size={14} />
          {j.no} 담당자 확인
        </span>
      ))}
      {!match.length && !filter && !uses.length && !reviews.length && (
        <span className="fieldUse82 local">
          <ScanEye size={14} />
          여기서 확인
        </span>
      )}
    </>
  )
}

export function ExecutionScope({ run, node, ops, only }) {
  const plans = planForRun(run, node, ops, only)
  return plans.map((v) => (
    <section key={v.id} className="preflight82" aria-label="실행 전 전달 범위">
      <div className="preHead82">
        <b>
          <Link2 size={15} /> {v.title}
        </b>
        {!v.error && <strong>{v.requests}회 조회 예정</strong>}
      </div>
      <div className="countRail82">
        <span>
          조회 결과<b>{v.total}건</b>
        </span>
        {v.total !== v.selected && (
          <>
            <ChevronRight />
            <span>
              선별 후<b>{v.selected}건</b>
            </span>
          </>
        )}
        {v.matching != null && (
          <>
            <ChevronRight />
            <span>
              조건 일치<b>{v.matching}건</b>
            </span>
          </>
        )}
        <ChevronRight />
        <span>
          {v.only ? '일치만 전달' : v.total === v.sent ? '전체 전달' : '전달 대상'}
          <b>{v.sent}건</b>
        </span>
      </div>
      {v.error ? (
        <p role="alert">{v.error}</p>
      ) : (
        <div className="send82">
          <small>
            {v.field} ·{' '}
            {v.mode === 'batch'
              ? '한 번에 전달'
              : v.unit === 'unique'
                ? '중복 제외'
                : v.mode === 'each'
                  ? '한 건씩 전달'
                  : '단일 값'}
          </small>
          {v.values.length <= 8 ? (
            <div>
              {v.values.map((s, i) => (
                <code key={i}>{s}</code>
              ))}
            </div>
          ) : (
            <details>
              <summary>전달값 {v.values.length}건</summary>
              <div>
                {v.values.map((s, i) => (
                  <code key={i}>{s}</code>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
      {v.matching != null && v.matching < v.sent && (
        <div className="planWarning82">
          분기 조건만 적용해 일치하지 않은 {v.sent - v.matching}건도 함께 보냅니다.
        </div>
      )}
    </section>
  ))
}
export function DecisionHint({ node, flow, verdict }) {
  const judge = node.route?.judge
  const action = verdict === 'action_required'
  const held = verdict === 'unknown' || verdict === 'failed' || (action && !judge)
  const dest = judge
    ? action
      ? node.route.rules[0].to
      : node.route.otherwise
    : node.route?.mode === 'end'
      ? ''
      : node.route
        ? node.route.next
        : flow.jobs[flow.jobs.findIndex((j) => j.node.id === node.id) + 1]?.node.id
  const to = flow.jobs.find((j) => j.node.id === dest)
  if (!verdict)
    return judge ? <p className="judgeText82">판정을 고르면 이어질 작업을 미리 볼 수 있습니다.</p> : null
  return (
    <div role="status" className={'judgeText82 ' + (held ? 'held' : 'confirmed')}>
      <CornerDownRight size={15} />
      {held
        ? '현재 작업에서 보류합니다. 남은 일을 메모해 주세요.'
        : !judge && node.route?.mode === 'branch'
          ? '확인 후 API 결과에 따라 다음 작업을 정합니다.'
          : to
            ? '다음 작업 · ' + to.no + ' ' + to.node.name
            : '이 작업으로 절차를 마칩니다.'}
    </div>
  )
}

export function VerdictBadge({ event }) {
  if (!event) return null
  return (
    <span
      className={
        'business82 ' +
        (event.held || event.verdict === 'unchecked'
          ? 'hold'
          : event.verdict === 'action_required'
            ? 'action'
            : 'done')
      }
    >
      {event.label}
      {event.held && event.verdict !== 'unknown' ? ' · 보류' : ''}
    </span>
  )
}
export function Timeline({ items, compact = false }) {
  if (!items?.length) return null
  return (
    <section className={'history82 ' + (compact ? 'compact' : '')} aria-label="담당자 판정 이력">
      {!compact && <h4>담당자 판정</h4>}
      {items.map((v, i) => (
        <div key={i}>
          <div>
            <VerdictBadge event={v} />
            <small>
              {v.actor} · {date(v.at)}
            </small>
          </div>
          {v.checks?.length > 0 && <small>확인함 · {v.checks.join(' · ')}</small>}
          {v.note && <p>{v.note}</p>}
        </div>
      ))}
    </section>
  )
}
export function ActualPath({ record, choose }) {
  if (!record?.receipts?.length) return null
  return (
    <div className="taken82" aria-label="실제로 수행한 경로">
      {record.receipts.map((o, i) => {
        const job = record.byId.get(o.job_id)
        if (!job) return null
        return (
          <button type="button" key={i} data-past95={i} onClick={() => choose(job)}>
            <span>
              {job.no} {job.name}
            </span>
            {o.to && (
              <span>
                <small>{o.caption}</small>
                <ChevronRight size={12} />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function MapExits({ job, proc, focus }) {
  const paths = job?.outcomes || []
  const before = proc.jobs.filter((a) => a.outcomes?.some((o) => o.to === job.id))
  return (
    <div className="linked82">
      {before.length > 1 && (
        <strong>
          <GitMerge size={15} />
          {before.length}개 경로 합류 · 한 번만 수행
        </strong>
      )}
      {paths.length ? (
        <>
          <strong>
            <GitBranch size={15} />
            이어지는 작업
          </strong>
          {paths.map((e, i) => {
            const n = proc.byId.get(e.to)
            return (
              <button type="button" key={i} disabled={!n} onClick={() => focus(n)}>
                <span>{pathBadge(e)}</span>
                <ArrowRight size={13} />
                <span>{n ? n.no + ' ' + n.name : '종료'}</span>
              </button>
            )
          })}
        </>
      ) : (
        <strong>여기서 종료</strong>
      )}
    </div>
  )
}
export function LargeGraph({ proc, graph, selected, select, label }) {
  const [level, setLevel] = useState('near')
  const source = selected?.startsWith('j:')
    ? proc.byId.get(selected.slice(2))?.stageId
    : selected?.startsWith('s:')
      ? selected.slice(2)
      : null
  const [sid, setStage] = useState(source || proc.stages[0].id)
  const [query, search] = useState('')
  const [forks, onlyForks] = useState(false)
  const rail = useRef()
  useEffect(() => {
    if (source) setStage(source)
  }, [source])
  const i = Math.max(
    0,
    proc.stages.findIndex((s) => s.id === sid),
  )
  const windowSize = Math.min(proc.stages.length, 3)
  const start = Math.max(0, Math.min(i - 1, proc.stages.length - windowSize))
  const near = useMemo(() => {
    const stageIds = new Set(proc.stages.slice(start, start + windowSize).map((s) => 's:' + s.id))
    const nodes = graph.nodes.filter((n) => stageIds.has(n.id) || stageIds.has(n.group))
    const keys = new Set(nodes.map((n) => n.id))
    return { nodes, links: graph.links.filter((l) => keys.has(l.a) && keys.has(l.b)) }
  }, [graph, start, windowSize])
  const info = proc.stages.map((s) => {
    const tasks = s.jobs.filter((j) =>
      (j.outcomes || []).some(
        (o) => o.via === 'match' || ((o.via === 'fail' || o.via === 'empty') && o.to),
      ),
    )
    return { stage: s, tasks }
  })
  const contains = ({ stage: s, tasks }, term) =>
    (!forks || tasks.length) &&
    (!term.trim() ||
      [s.name, String(s.number), ...s.jobs.map((j) => j.no + ' ' + j.name)]
        .join(' ')
        .toLowerCase()
        .includes(term.trim().toLowerCase()))
  const stages = info.filter((row) => contains(row, query))
  useEffect(() => {
    const active = rail.current?.querySelector('[aria-current=true]')
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [i, level])
  return (
    <div className="longMap82">
      <div className="longTools82">
        <span>
          <Layers3 size={16} /> {proc.stages.length}단계 · {proc.jobs.length}작업
        </span>
        <div className="seg82">
          <button type="button" aria-pressed={level === 'near'} onClick={() => setLevel('near')}>
            단계별 보기
          </button>
          <button type="button" aria-pressed={level === 'all'} onClick={() => setLevel('all')}>
            전체 노드
          </button>
        </div>
      </div>
      <div className="longBody82">
        {level === 'near' && (
          <aside>
            <label>
              <Search size={14} />
              <input
                value={query}
                aria-label="단계와 작업 찾기"
                placeholder="단계, 작업, 번호"
                onChange={(e) => {
                  const value = e.target.value
                  search(value)
                  const found = value.trim() && info.find((row) => contains(row, value))
                  if (found) setStage(found.stage.id)
                }}
              />
            </label>
            <button
              className="text82"
              type="button"
              aria-pressed={forks}
              onClick={() => {
                if (!forks) {
                  const found = stages.find((s) => s.tasks.length)
                  if (found && !info[i].tasks.length) setStage(found.stage.id)
                }
                onlyForks(!forks)
              }}
            >
              <GitBranch size={15} />
              분기·예외 {info.filter((s) => s.tasks.length).length}곳{forks && <Check size={15} />}
            </button>
            <div ref={rail} className="stageRail82">
              {stages.map(({ stage: s, tasks }) => (
                <button
                  key={s.id}
                  onClick={() => setStage(s.id)}
                  aria-current={s.id === sid || undefined}
                  type="button"
                >
                  <span>{String(s.number).padStart(2, '0')}</span>
                  <b>{s.name}</b>
                  {tasks.length > 0 && <GitBranch aria-label="분기 단계" size={16} />}
                </button>
              ))}
              {!stages.length && <p>일치하는 단계가 없습니다.</p>}
            </div>
          </aside>
        )}
        <section>
          {level === 'near' && (
            <div className="here82">
              <strong>
                {proc.stages[i].number}단계 · {proc.stages[i].name}
              </strong>
              <small>
                {start + 1}~{start + windowSize}단계 표시
              </small>
            </div>
          )}
          <Network
            key={level + '-' + start}
            graph={level === 'all' ? graph : near}
            selected={
              level === 'all'
                ? selected
                : selected &&
                    near.nodes.some(
                      (n) => n.id === selected && (n.stage?.id === sid || n.job?.stageId === sid),
                    )
                  ? selected
                  : undefined
            }
            select={select}
            label={label}
          />
          {level === 'near' && (
            <div className="stageJobs82">
              {proc.stages[i].jobs.map((j) => (
                <button key={j.id} type="button" onClick={() => select({ job: j })}>
                  <b>{j.no}</b>
                  {j.name}
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
