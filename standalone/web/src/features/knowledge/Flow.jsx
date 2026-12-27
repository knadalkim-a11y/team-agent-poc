import { UsageLabels } from './Clarity.jsx'
import React, { useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Braces, ChevronRight, CodeXml, GitFork } from 'lucide-react'
import { kind, sourceNames } from '../../domain/graph/model.js'
import { JobIcon, Modal, useWork } from '../../shared/WorkspaceUI.jsx'

export function Endpoint({ op }) {
  return (
    <span className="endpoint" title={op.method + ' ' + op.path}>
      <strong>{op.method}</strong>
      <code>{op.path}</code>
    </span>
  )
}

export function BindingList({ job, pick, proc, raw = true, prerequisites = true }) {
  function label(peer) {
    const parent = proc?.byId.get(peer.ownerId)
    if (parent?.uses?.length === 1) return parent.no + ' ' + parent.name
    return peer.no + ' ' + (peer.ownerId ? peer.op.name : peer.name)
  }
  if (job.uses)
    return (
      <div className="bindingList">
        {job.uses.map((call) => (
          <section key={call.id}>
            <h3>
              {call.order}. {call.op?.name || '접근 제한'}
            </h3>
            <BindingList job={call} pick={pick} proc={proc} raw={raw} prerequisites={prerequisites} />
          </section>
        ))}
      </div>
    )
  return (
    <div className="bindingList">
      {job.api?.restricted ? (
        <p>현재 권한으로 확인할 수 없는 API이거나 명세를 찾을 수 없습니다.</p>
      ) : job.op ? (
        <>
          <h4>입력 출처</h4>
          {job.api.inputs.map((item) => {
            const arg = job.op.inputs.find((f) => f.name === item.name)
            const edge = job.sources.find((link) => link.dest.name === item.name)
            return (
              <div className="pair" key={item.name}>
                <span>
                  {edge ? (
                    <button className="link" onClick={() => pick(edge.from)}>
                      {label(edge.from)} · {edge.origin.label || edge.origin.path}
                      {raw && <code>{edge.origin.path}</code>}
                    </button>
                  ) : (
                    item.label || sourceNames[item.kind] || '확인 불가'
                  )}
                </span>
                <ArrowRight size={14} />
                <span>
                  {arg?.label || item.name}
                  {raw && <code>{item.name}</code>}
                </span>
              </div>
            )
          })}
          {!job.api.inputs.length && <small>연결한 입력 항목이 없습니다.</small>}
          <h4>결과 사용처</h4>
          {job.api.outputs.map((path) => {
            const field = job.op.fields.find((f) => f.path === path)
            const uses = job.targets.filter((link) => link.origin.path === path)
            return (
              <div className="pair" key={path}>
                <span>
                  {field?.label || path}
                  {raw && <code>{path}</code>}
                </span>
                <ArrowRight size={14} />
                <span>
                  {uses.map(({ to, dest }) => (
                    <button
                      className="link"
                      key={JSON.stringify([to.id, dest.name])}
                      onClick={() => pick(to)}
                    >
                      {label(to)} · {dest.label || dest.name}
                      {raw && <code>{dest.name}</code>}
                    </button>
                  ))}
                  <UsageLabels call={job} path={path} proc={proc} />
                </span>
              </div>
            )
          })}
          {!job.api.outputs.length && <small>선택한 결과 항목이 없습니다.</small>}
        </>
      ) : (
        <>
          <h4>{kind(job)} 작업</h4>
          <p>
            {job.inputs?.length
              ? '입력 항목 · ' + job.inputs.map((f) => f.label || f.name || f).join(', ')
              : job.outcomes?.some((o) => o.judge)
                ? '담당자가 고른 판정에 따라 다음 작업이 정해집니다.'
                : '담당자가 직접 확인합니다.'}
          </p>
        </>
      )}
      {prerequisites && !!job.requires.length && (
        <>
          <h4>먼저 완료할 작업</h4>
          {job.requires.map((prior) => (
            <button key={prior.id} className="jump" onClick={() => pick(prior)}>
              <JobIcon job={prior} />
              {prior.no} {prior.name}
              <ChevronRight size={14} />
            </button>
          ))}
        </>
      )}
    </div>
  )
}

function Arc({ count, after = false, horizontal = false }) {
  const n = Math.min(count, 2)
  if (!n) return <div className="arcs emptyArcs" />
  return (
    <div className={'arcs ' + (after ? 'after' : '') + (horizontal ? ' across' : '')} aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {Array.from({ length: n }, (_, i) => {
          const a = n === 1 ? 50 : i === 0 ? 24 : 76
          const b = n === 1 ? 50 : i === 0 ? 32 : 68
          return (
            <path
              key={i}
              vectorEffect="non-scaling-stroke"
              d={'M ' + a + ' 0 C ' + a + ' 52 ' + b + ' 48 ' + b + ' 100'}
            />
          )
        })}
      </svg>
      {Array.from({ length: n }, (_, i) => (
        <React.Fragment key={i}>
          <i style={{ '--a': (n === 1 ? 50 : i ? 76 : 24) + '%' }} />
          <i className="end" style={{ '--a': (n === 1 ? 50 : i ? 68 : 32) + '%' }} />
        </React.Fragment>
      ))}
    </div>
  )
}

export default function Flow({ proc, job, horizontal = false, onPick, onOpen }) {
  const { guide, tools } = useWork()
  const [raw, show] = useState(false)
  const [more, expand] = useState(false)
  function pick(other) {
    expand(false)
    ;(onPick || ((j) => guide(proc, j)))(other)
  }
  function cards(items, out = false) {
    const sources = items.map((edge) => {
      const peer = out ? edge.to : edge.from
      const from = raw ? edge.origin.path : edge.origin.label
      const to = raw ? edge.dest.name : edge.dest.label
      return { peer, title: peer.no + ' ' + peer.name, caption: from === to ? from : from + ' → ' + to }
    })
    if (!out)
      for (const arg of job.api?.inputs || []) {
        if (arg.kind === 'result') continue
        const param = job.op?.inputs.find((f) => f.name === arg.name)
        sources.push({
          title: sourceNames[arg.kind] || '출처 확인 불가',
          caption: (arg.label ? arg.label + ' → ' : '') + (raw ? arg.name : param?.label || arg.name),
        })
      }
    return sources
  }
  const sources = cards(job.sources)
  const targets = cards(job.targets, true)
  const conditions = (job.outcomes || []).filter(
    (o) => !o.judge && o.via === 'match' && o.connection_id === job.api?.connection_id,
  )
  if (!targets.length && conditions.length) {
    for (const c of conditions)
      targets.push({ peer: proc.byId.get(c.to), title: '분기 판단', caption: c.caption })
  }
  const group = (items, empty) => {
    return (
      <div className="flowGroup">
        {items.slice(0, 2).map(({ peer, title, caption }, i) => {
          const content = (
            <>
              <b>
                {title}
                {peer && <ChevronRight size={12} />}
              </b>
              <span>{caption}</span>
            </>
          )
          return peer ? (
            <button key={i} className="flowCard" onClick={() => pick(peer)}>
              {content}
            </button>
          ) : (
            <div className="flowCard" key={i}>
              {content}
            </div>
          )
        })}
        {!items.length && <small>{empty}</small>}
      </div>
    )
  }
  const open = horizontal ? () => guide(proc, job) : () => tools(job.op, job, proc)
  return (
    <>
      <div className={'flowFrame ' + (horizontal ? 'horizontal' : 'vertical')}>
        {horizontal ? (
          <div className="flowHead labels">
            <span>입력 출처</span>
            <ArrowRight size={13} />
            <span>이 절차에서의 작업</span>
            <ArrowRight size={13} />
            <span>결과 사용처</span>
          </div>
        ) : (
          <div className="flowHead">
            <b>입력 출처</b>
            <button className="btn" aria-pressed={raw} onClick={() => show(!raw)}>
              <CodeXml size={14} />
              {raw ? '표시명' : '필드명'}
            </button>
          </div>
        )}
        <div className="flowAxis">
          {group(sources, '입력 연결 없음')}
          <Arc count={sources.length} horizontal={horizontal} />
          {horizontal && <ArrowDown size={14} className="mobileArrow" />}
          <button className="flowMain" onClick={onOpen || open}>
            {horizontal ? (
              <>
                <small>
                  {job.stageNo}단계 · {job.stage}
                </small>
                <strong>
                  {job.no} {job.name}
                </strong>
                <span>
                  작업 열기 <ChevronRight size={13} />
                </span>
              </>
            ) : (
              <>
                <span className="mark">
                  <Braces size={19} />
                </span>
                <span>
                  <strong>{job.op.name}</strong>
                  <Endpoint op={job.op} />
                </span>
                <ArrowUpRight size={15} />
              </>
            )}
          </button>
          <Arc count={targets.length} horizontal={horizontal} after />
          {horizontal && <ArrowDown size={14} className="mobileArrow" />}
          {group(targets, '결과는 이 작업에서 확인합니다.')}
        </div>
        {!horizontal && (
          <div className="flowHead after">
            <b>결과 사용처</b>
            <small>
              {job.targets.length > 0
                ? '후속 API 입력 ' + job.targets.length + '개'
                : conditions.length
                  ? '분기 판단'
                  : '여기서 확인'}
            </small>
          </div>
        )}
        {(targets.length > 2 || sources.length > 2) && (
          <button className="link more" onClick={() => expand(true)}>
            <GitFork size={14} />
            입력 {sources.length}개 · 후속 연결 {targets.length}개 모두 보기
          </button>
        )}
      </div>
      {more && (
        <Modal title="전체 데이터 연결" close={() => expand(false)} large>
          <BindingList job={job} pick={pick} />
        </Modal>
      )}
    </>
  )
}
