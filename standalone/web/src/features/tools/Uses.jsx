import { useLoad } from '../../shared/ActionUI.jsx'
import { linksOf, screened } from '../../domain/connections/plan.js'
import { decide, outcomeTitle, project } from '../../domain/graph/routing.js'
import { outline } from '../../domain/graph/actions.js'
import React, { useState } from 'react'
import { GitBranch, CornerDownRight, Check, LocateFixed, Network } from 'lucide-react'
import { benchState, rememberBench } from './benchState.js'
import { useWork, SearchBox } from '../../shared/WorkspaceUI.jsx'
import { previewOnly } from '../../domain/connections/methods.js'
import { findText } from '../../domain/graph/model.js'

export function usageText({ job, proc }, suggestion) {
  const stageJob = proc.byId.get(job.ownerId || job.id) || job
  const rules = (job.outcomes || []).filter(
    (o) =>
      (o.field || (o.via === 'match' && !o.judge && !stageJob.uses?.[1])) &&
      o.to &&
      (!o.connection_id || o.connection_id === job.api.connection_id),
  )
  const routes = rules.map((o) => {
    const when = outcomeTitle(o, proc, stageJob)
    const field = job.op.fields.find(
      (f) => f.path === o.field || (f.label && when.startsWith(f.label + ' = ')),
    )
    return {
      when,
      to: proc.byId.get(o.to)?.name || '다음 작업',
      label: field?.label || o.field || '조회 결과',
    }
  })
  const chains = new Map()
  for (const edge of job.targets) {
    if (suggestion && suggestion.id !== (edge.to.ownerId || edge.to.id)) continue
    const target = edge.to.op?.name || edge.to.name
    if (!chains.has(target)) chains.set(target, new Set())
    chains.get(target).add(edge.origin.label || edge.origin.path)
  }
  const send = [...chains].map(([to, fields]) => [...fields].join(' · ') + ' → ' + to)
  const messages = []
  if (routes.length) {
    const keys = [...new Set(routes.map((r) => r.label))]
    messages.push({
      kind: 'rule',
      text: suggestion ? '예상 경로 → ' + suggestion.to : keys.join('·') + '에 따라 분기',
    })
  }
  for (const s of send) messages.push({ kind: 'send', text: s })
  const human = proc.jobs.find(
    (x) =>
      x.review_source?.job_id === stageJob.id && x.review_source?.connection_id === job.api.connection_id,
  )
  if (human) messages.push({ kind: 'check', text: '담당자 확인 → ' + human.name })
  if (!messages.length)
    messages.push({
      kind: 'check',
      text: stageJob.human_confirmation ? '담당자가 조회 결과 확인' : '이 작업에서 결과 확인',
    })
  return { stageJob, routes, messages }
}

export default function Locations({ tool, entry, focus, onConnect, allow, trial, children }) {
  const { go, bridge } = useWork()
  const [term, set] = useState(() => benchState(bridge, tool)?.term || '')
  const projections = useProjection(bridge, tool, trial)
  const rows = tool.uses.filter(({ proc, job }) =>
    findText(term, proc.name, job.stage, job.name, proc.system_id),
  )
  const total = new Set(rows.map((row) => row.proc.id)).size
  return (
    <section className="locations88" aria-label="사용 위치">
      <header>
        <h3>사용 위치</h3>
        <span>
          {total}개 절차 · {rows.length}곳
        </span>
        {allow && (
          <button type="button" className="link join88" onClick={onConnect} aria-expanded={focus}>
            <Network size={16} />
            {focus ? '연결 설정 닫기' : '업무절차에 연결'}
          </button>
        )}
      </header>
      {children}
      {tool.uses.length > 5 && (
        <SearchBox value={term} change={set} placeholder="사용 절차, 단계, 작업 검색" />
      )}
      {rows.length ? (
        <div className="where88">
          <div className="whereHead88" aria-hidden="true">
            <span>업무 절차</span>
            <span>단계와 작업</span>
            <span>결과 활용</span>
            <span />
          </div>
          {rows.map((row) => {
            const { proc, job } = row
            const pinned = tool.version !== job.op.version
            const suggestion = trial?.rows && !pinned ? projections?.get(job) : null
            const { stageJob: j, routes, messages } = usageText(row, suggestion)
            const label = proc.name + ' · ' + j.no + ' ' + j.name + ' 작업 보기'
            return (
              <button
                type="button"
                key={JSON.stringify([proc.id, job.id])}
                className="whereRow88"
                data-usage89={JSON.stringify([proc.id, job.id])}
                onClick={(event) => {
                  const el = event.currentTarget
                  rememberBench(bridge, tool, {
                    term,
                    spot: { id: el.dataset.usage89, scroll: el.closest('.toolPanel')?.scrollTop || 0 },
                  })
                  go({
                    space: 'guide',
                    id: proc.id,
                    version: proc.version,
                    job: j.id,
                    source89: {
                      tool: tool.id,
                      name: tool.name,
                      proc: proc.id,
                      job: j.id,
                      api: job.api.connection_id,
                      tested: !!trial,
                    },
                  })
                }}
                aria-current={entry?.job === job ? 'location' : undefined}
                title={label}
              >
                <span className="business88">
                  <strong>{proc.name}</strong>
                  <small>
                    {proc.system_id} · 게시 {proc.version}판
                    {pinned ? ' · API ' + job.op.version + '판' : ''}
                  </small>
                </span>
                <span className="task88">
                  <small>
                    {j.stageNo}단계 · {j.stage}
                  </small>
                  <b>
                    <span>{j.no}</span> {j.name}
                  </b>
                </span>
                <span className="resultUse88">
                  {messages.map(({ kind, text }, i) => {
                    const Glyph = kind === 'send' ? CornerDownRight : kind === 'rule' ? GitBranch : Check
                    return (
                      <span key={i}>
                        <Glyph size={15} aria-hidden="true" />
                        {text}
                      </span>
                    )
                  })}
                  {messages.length === 1 && suggestion && <small>{suggestion.when}</small>}
                  {messages.length === 1 && !suggestion && routes.length > 0 && (
                    <small>
                      {routes[0].when.includes(' = ')
                        ? routes[0].when.split(' = ').at(-1) + '일 때'
                        : routes[0].when}{' '}
                      → {routes[0].to}
                    </small>
                  )}
                </span>
                <span className="jump88">
                  <LocateFixed size={15} aria-hidden="true" />
                  작업 보기
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="unused88">
          {term
            ? '일치하는 사용 위치가 없습니다.'
            : previewOnly(tool)
              ? '연결된 업무절차가 없습니다. 데이터를 바꿀 수 있는 요청은 전송 전에 내용만 확인할 수 있습니다.'
              : '아직 게시된 업무절차에서 사용하지 않습니다.'}
        </div>
      )}
    </section>
  )
}

// Show a prediction only for the exact publication and single connected
// operation. Never follow the edge or submit another API request.
function nextJob(proc, job, values, w) {
  if (!w?.published || w.published_version !== proc.version || !values) return null
  const key = job.ownerId || job.id,
    def = w.published,
    node = def.nodes[key]
  if (!node?.route || node.route.judge) return null
  const calls = linksOf(node)
  const call = calls.find((c) => c.id === node.route.connection_id) || calls.at(-1)
  if (
    calls.length !== 1 ||
    !call ||
    call.id !== job.api.connection_id ||
    call.version !== job.op.version ||
    call.operation_id !== job.op.id ||
    call.per
  )
    return null
  const rows = values.filter((row) => screened(call, row))
  const e = decide(project(outline(def), [job.op]), key, rows.length ? 'ok' : 'empty', rows)
  const to = e?.to && proc.byId.get(e.to)
  if (!to || !['match', 'other', 'empty'].includes(e.kind)) return null
  const path = job.outcomes?.find(
    (o) =>
      o.to === e.to &&
      (e.kind === 'match'
        ? o.via === 'match' && 'match' + (o.rule - 1) === e.id
        : o.via === (e.kind === 'other' ? 'otherwise' : e.kind)),
  )
  if (!path) return null
  return { to: to.name, id: to.id, when: outcomeTitle(path, proc, proc.byId.get(key)) }
}

function useProjection(bridge, tool, trial) {
  const result = useLoad(
    async (signal) => {
      const projected = new Map()
      if (!trial?.rows) return { trial, projected }
      const possible = tool.uses.filter(
        ({ job }) =>
          job.api?.connection_id &&
          job.op.version === tool.version &&
          job.outcomes?.some((o) => o.via === 'match' && !o.judge),
      )
      for (const system_id of new Set(possible.map(({ proc }) => proc.system_id))) {
        if (signal.aborted) break
        const { workflows } = await bridge.inspect('state', { system_id }, signal)
        for (const { job, proc } of possible.filter((row) => row.proc.system_id === system_id)) {
          const w = workflows?.find((item) => item.id === proc.id)
          projected.set(job, nextJob(proc, job, trial.rows, w))
        }
      }
      return { trial, projected }
    },
    [trial, tool.id, tool.version],
  )
  return result.value?.trial === trial ? result.value?.projected : null
}
