import { Connections } from '../Insight.jsx'
import { StepEvidence, RunProgress, useGuideRunId } from '../Continuity'
import { useState, useMemo, useLayoutEffect, useRef } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Braces,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CircleCheck,
  Flag,
  GitBranch,
  History,
  Network,
  UserRound,
  Cable,
  CodeXml,
} from 'lucide-react'
import { Icon, useBox } from '../model/common'
import { useK, Pick } from '../model/Kits'
import { knowledge as k } from '../knowledge.js'
import { evidence } from '../model/business.js'
import { trace } from './guide.js'
import { actionFor, actionNames, rolesAt } from '../semantics.js'

const find = (guide, job) => guide.places.find((p) => p.job.id === job.id)
function Tracks({ ports, inward, signal, select }) {
  if (!ports.length) return null
  return (
    <svg
      viewBox="0 0 1000 100"
      className={'bWires ' + (inward ? 'into' : 'outof')}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {ports.map((p, i) => {
        const x = (1000 * (i + 0.5)) / ports.length,
          y = 500 + (x - 500) * 0.52
        const active = p.job && signal.point === p.job.id
        const a = inward ? x : y,
          b = inward ? y : x
        const d = 'M' + a + ' 0 C ' + a + ' 62 ' + b + ' 38 ' + b + ' 100'
        return (
          <g key={i} className={(active ? 'on ' : '') + (p.job ? '' : 'fixed')} data-link={p.job?.id}>
            <path vectorEffect="non-scaling-stroke" d={d} />
            {p.job && (
              <path
                className="bWireHit"
                vectorEffect="non-scaling-stroke"
                d={d}
                onMouseEnter={() => signal.setPoint(p.job.id)}
                onMouseLeave={() => signal.setPoint('')}
                onClick={() => select(p.job)}
              >
                <title>
                  {p.name} · {p.producer} → {p.consumer}
                </title>
              </path>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function Chip({ info, select, signal, labels }) {
  const { job, name, text, field, producer, consumer } = info
  const Component = job ? 'button' : 'div'
  const arrow = producer !== consumer
  return (
    <Component
      className={'bPort' + (signal.point === job?.id ? ' on' : '')}
      title={producer + (arrow ? ' → ' + consumer : '')}
      data-peer={job?.id}
      data-source={producer}
      data-target={consumer}
      {...(job
        ? {
            onClick: () => select(job),
            onMouseEnter: () => signal.setPoint(job.id),
            onMouseLeave: () => signal.setPoint(''),
            onFocus: () => signal.setPoint(job.id),
            onBlur: () => signal.setPoint(''),
          }
        : {})}
    >
      <span className="bOrigin">
        {job && <em>{job.no}</em>}
        {name}
        {job && <ChevronRight size={13} />}
      </span>
      <span className="bField">
        {labels ? (
          <code>
            {producer}
            {arrow && <> → {consumer}</>}
          </code>
        ) : (
          <>
            {text}
            {!job
              ? (info.kind === 'constant' ? ' · ' : ' · 예시 ') + producer
              : field !== text && (
                  <>
                    {' '}
                    <ArrowRight size={12} /> {field}
                  </>
                )}
          </>
        )}
      </span>
      <span className="bFin" aria-hidden="true" />
    </Component>
  )
}

// Two or fewer ports use the symmetric graph. With three or more consumers,
// switch to a vertical branch list so that every title and key remains readable.
function PortGroup({ list, inward, labels, signal, select }) {
  const nodes = list.map((info, i) => <Chip key={i} {...{ info, select, signal, labels }} />)
  const many = list.length > 2
  return (
    <div className={'bPorts ' + (inward ? 'before' : 'after') + (many ? ' many' : '')}>
      <div className="bPortList">{nodes}</div>
      {!many ? (
        <Tracks ports={list} inward={inward} signal={signal} select={select} />
      ) : (
        <div className="bBranchFan">
          <ArrowDown size={16} />
        </div>
      )}
    </div>
  )
}
function Visual({ guide, current, select, point, setPoint, connection }) {
  const nav = useK()
  const [labels, toggle] = useState(false)
  const { sources, targets, op, retained } = connection
  const props = { labels, signal: { point, setPoint }, select: (job) => select(find(guide, job)) }
  const portMarks = (list, position) =>
    list.length <= 2 &&
    list.map((p, i) => (
      <span
        key={i}
        className={'bTerminal ' + position + (p.job && point === p.job.id ? ' on' : '')}
        style={{ left: 50 + (((i + 0.5) / list.length) * 100 - 50) * 0.689 + '%' }}
      />
    ))
  return (
    <section className="bVisual" aria-label="작업의 데이터 연결">
      <div className="bVHead">
        <span className="bDot" />
        <b>{sources.length ? '입력 출처' : '입력 항목 없음'}</b>
        <button className="bLabels" aria-pressed={labels} onClick={() => toggle(!labels)}>
          <CodeXml size={15} />
          필드명
        </button>
      </div>
      {sources.length > 0 && <PortGroup list={sources} inward={true} {...props} />}
      <button
        className="bOp"
        title="도구에서 API 사용처 열기"
        onClick={() => nav.toTask(current.tid, guide.proc.id, current.job.id)}
      >
        {portMarks(sources, 'in')}
        <span className="bOpGlyph">
          <Braces size={21} />
        </span>
        <span className="bOpText">
          <b>{op.name}</b>
          <code>
            <strong>{op.method}</strong> {op.path}
          </code>
        </span>
        <ArrowUpRight size={16} />
        {portMarks(targets, 'out')}
      </button>
      {targets.length > 0 && <PortGroup list={targets} inward={false} {...props} />}
      {retained.length > 0 && (
        <div className="bHeld">
          <span>
            <ArrowDown size={14} />이 작업에 보관
          </span>
          <p>
            {retained.map((f) => (
              <span key={f.key}>{labels ? <code>{f.key}</code> : f.name}</span>
            ))}
          </p>
        </div>
      )}
      <div className="bVHead end">
        <span className="bDot" />
        <b>{targets.length ? '후속 API 입력' : '후속 API로 전달하는 값 없음'}</b>
        {targets.length > 0 && <small>{targets.length}개 연결</small>}
      </div>
    </section>
  )
}

function Handoff({ gate }) {
  const nav = useK()
  const next = k.procs[gate.to]
  return (
    <div className="bCase">
      <div className="bIf">
        <GitBranch size={15} />
        인계 조건
      </div>
      <p>{gate.meaning}</p>
      <button
        className={'bNext kp-' + next.category}
        onClick={() => nav.showEdge(gate)}
        title="지도에서 인계 조건 보기"
      >
        <span>{gate.condition}</span>
        <ArrowRight size={15} />
        <strong>{next.name}</strong>
        <ArrowUpRight size={15} />
      </button>
    </div>
  )
}
function TaskMeaning({ place, reading = false }) {
  const roles = rolesAt(place)
  return (
    <div className="bMeaning">
      <span>
        {reading && <>{place.tid ? 'API' : '담당자'} · </>}
        <b>{actionNames[actionFor(place)]}</b>
      </span>
      {roles.map((r) => (
        <span key={r.id + r.role} title={r.basis}>
          <b>{r.name}</b> · {r.role}
          <small className={r.status === 'candidate' ? 'bSuggested' : undefined}>
            {r.status === 'candidate' ? '검토 후보' : '지정됨'}
          </small>
        </span>
      ))}
    </div>
  )
}

function PassageLink({ place, select }) {
  return (
    <button className="bPassage" data-peer={place.job.id} onClick={() => select(place)}>
      <span>{place.job.no}</span> {place.job.name}
      <ChevronRight size={13} />
    </button>
  )
}

// STEP numbers refer only to reading order. A data binding already appears in
// the field diagram. Only independently declared completion rules belong here.
function CompletionLinks({ places, select, label }) {
  if (!places?.length) return null
  const list = places.map((p) => <PassageLink key={p.id} place={p} select={select} />)
  return (
    <div className="bCompletion">
      <b>{label}</b>
      <div>
        {list.slice(0, 4)}
        {list.length > 4 && (
          <details key={places[0].id}>
            <summary>
              나머지 {list.length - 4}개 <ChevronDown size={14} />
            </summary>
            {list.slice(4)}
          </details>
        )}
      </div>
    </div>
  )
}

function Criteria({ guide, place, select }) {
  return (
    <div className="bRules">
      <CompletionLinks places={place.deps} select={select} label="먼저 완료" />
      <div className="ct-criterion">
        <CircleCheck size={14} />
        <b>완료 기준</b>
        <span>{place.criterion}</span>
      </div>
      <CompletionLinks places={guide.afterCompletion.get(place)} select={select} label="완료 후 진행" />
    </div>
  )
}

function Manual({ guide, current, select }) {
  const { job } = current
  const nav = useK()
  const pos = guide.places.indexOf(current)
  const gates = guide.gates.filter((g) => g.job === job.id)
  const moment = evidence.find((e) => e.pid === guide.proc.id && e.job === job.id)
  const before = guide.places[pos - 1],
    after = guide.places[pos + 1]
  return (
    <section className="bManual">
      <Criteria guide={guide} place={current} select={select} />
      {gates.map((g) => (
        <Handoff key={g.id} gate={g} />
      ))}
      {moment && (
        <button className="bTrail" onClick={() => nav.record(moment.id)}>
          <History size={15} />
          기록 예시 · {moment.time} {moment.title}
          <ChevronRight size={14} />
        </button>
      )}
      <div className="bSequence">
        <h4>절차서 순서</h4>
        {[before, current, after].map((p, i) => {
          if (!p)
            return (
              <span key={i} className="bEdge">
                {i === 0 ? <CircleCheck size={15} /> : <Flag size={15} />}
                {i === 0 ? guide.start : guide.finish}
              </span>
            )
          const Tag = p === current ? 'span' : 'button'
          return (
            <Tag
              key={p.id}
              className={'bSeqRow' + (p === current ? ' on' : '')}
              onClick={p === current ? undefined : () => select(p)}
            >
              <span>{p.tid ? <Braces size={16} /> : <UserRound size={16} />}</span>
              <b>
                <em>{p.job.no}</em>
                {p.job.name}
              </b>
              {p !== current && <ChevronRight size={15} />}
            </Tag>
          )
        })}
      </div>
    </section>
  )
}

export function StepPanel({ guide, current, select, point, setPoint, phone }) {
  const nav = useK()
  const { job, proc, tid } = current
  const [index, total] = [guide.places.indexOf(current), guide.places.length]
  const host = useRef(null)
  const connection = useMemo(() => trace(current), [current])
  useLayoutEffect(() => {
    if (host.current) host.current.scrollTop = 0
    setPoint('')
  }, [current])
  return (
    <section className={'bPanel' + (phone ? ' small' : '')} aria-label="선택 작업">
      <div className="bPanelBody" ref={host}>
        <header className="bOpTop">
          <div className="bCrumb">
            <span>{job.stageNo}단계</span>
            <ChevronRight size={13} />
            {job.stageName}
            <div className="push" />
            <div className="bPager">
              <Icon
                label="이전 작업"
                disabled={index === 0}
                onClick={() => select(guide.places[index - 1])}
              >
                <ChevronLeft size={16} />
              </Icon>
              <span>
                작업 {index + 1} / {total}
              </span>
              <Icon
                label="다음 작업"
                disabled={index + 1 === total}
                onClick={() => select(guide.places[index + 1])}
              >
                <ChevronRight size={16} />
              </Icon>
            </div>
          </div>
          <h3 aria-live="polite">
            <em>{job.no}</em>
            {job.name}
            <span className={tid ? 'bTagApi' : 'bTagHuman'}>
              {tid ? <Braces size={14} /> : <UserRound size={14} />}
              {tid ? 'API' : '담당자'}
            </span>
          </h3>
          <TaskMeaning place={current} />
          {job.description !== current.criterion && <p>{job.description}</p>}
        </header>
        <StepEvidence place={current} />
        {connection ? (
          <Visual {...{ guide, current, select, point, setPoint, connection }} />
        ) : (
          <Manual {...{ guide, current, select }} />
        )}
        {connection && (
          <div className="bNotes">
            <Criteria guide={guide} place={current} select={select} />
            {guide.gates
              .filter((g) => g.job === job.id)
              .map((g) => (
                <Handoff key={g.id} gate={g} />
              ))}
          </div>
        )}
      </div>
      <footer className="bPanelFoot">
        {connection ? (
          <button className="bText" onClick={() => nav.flow(proc.id, job.id)}>
            <Cable size={15} />
            데이터 연결
          </button>
        ) : (
          <button className="bText" onClick={() => nav.toGuide(proc.id, job.id, true)}>
            <Network size={15} />
            GSOP 읽기
          </button>
        )}
        <Connections place={current} />
        <div className="push" />
        <button className="btn outline" onClick={() => nav.work(proc.id, job.id)}>
          작업 상세
          <ArrowUpRight size={16} />
        </button>
      </footer>
    </section>
  )
}

function Instruction({ p, guide, select, change, active }) {
  const nav = useK()
  const { job, proc } = p
  const connection = trace(p)
  const call = connection?.op
  const outgoing = guide.gates.filter((g) => g.job === job.id)
  return (
    <section className="bInstruction" data-passage={job.id} aria-current={active ? 'step' : undefined}>
      <h4>
        <button onClick={() => change(proc.id, job.id, false)} title="작업 보기">
          <em>{job.no}</em>
          <strong>{job.name}</strong>
          <ArrowUpRight size={14} />
        </button>
      </h4>
      <TaskMeaning place={p} reading />
      {job.description !== p.criterion && <p>{job.description}</p>}
      <CompletionLinks
        places={Array.from(new Set(p.inputs.map((i) => i.from).filter(Boolean)))}
        select={select}
        label="입력 출처"
      />
      <Criteria guide={guide} place={p} select={select} />
      <StepEvidence place={p} reading />
      {call ? (
        <details>
          <summary>
            <Braces size={15} /> {call.name} · 입력과 결과 <ChevronDown size={15} />
          </summary>
          <div className="bDocTrace">
            <button
              className="bApiLink"
              onClick={() => nav.toTask(p.tid, proc.id, job.id)}
              title="도구에서 API 사용처 열기"
            >
              <code>
                {call.method} {call.path}
              </code>{' '}
              <ArrowUpRight size={14} />
            </button>
            {connection.sources.map((i, idx) => (
              <span key={idx}>
                <b>입력</b>
                {i.job ? (
                  <>
                    <PassageLink place={find(guide, i.job)} select={select} /> {i.text}{' '}
                    <code>{i.producer}</code>
                  </>
                ) : (
                  <>
                    {i.name} · {i.kind !== 'constant' && '예시 '}
                    {i.producer}
                  </>
                )}
                {' → '}
                {i.field} <code>{i.consumer}</code>
              </span>
            ))}
            {connection.targets.map((i, idx) => (
              <span key={idx}>
                <b>전달</b>
                {i.text} <code>{i.producer}</code> →{' '}
                <PassageLink place={find(guide, i.job)} select={select} /> {i.field}{' '}
                <code>{i.consumer}</code>
              </span>
            ))}
            {connection.retained.length > 0 && (
              <span>
                <b>보관</b>
                {connection.retained.map((f) => f.name).join(', ')}
              </span>
            )}
          </div>
        </details>
      ) : null}
      {outgoing.map((gate) => (
        <Handoff key={gate.id} gate={gate} />
      ))}
    </section>
  )
}
export function Reader({ guide, current, change, select, direct, phone }) {
  const [host, size] = useBox()
  const runId = useGuideRunId()
  const watch = useRef(0)
  const fromPage = useRef(null)
  const { proc, places, stages } = guide
  function reveal() {
    const scroll = host.current,
      el = scroll.querySelector('[data-passage="' + current.job.id + '"]')
    if (!el) return
    const idx = places.indexOf(current)
    const target = current.job.no.endsWith('.1') ? el.closest('.bChapterPage') : el
    scroll.scrollTop =
      idx === 0
        ? 0
        : scroll.scrollTop + target.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 12
    watch.current = scroll.scrollTop
  }
  useLayoutEffect(() => {
    direct.current = reveal
    if (fromPage.current !== current) reveal()
    fromPage.current = null
    return () => {
      direct.current = null
    }
  }, [current, runId, size.w, size.h])
  // The embedded Korean font may finish after the first layout. Long guides
  // must still open on the requested passage when its line breaks change.
  useLayoutEffect(() => {
    let mounted = true
    document.fonts.ready.then(() => {
      if (mounted) direct.current?.()
    })
    return () => {
      mounted = false
    }
  }, [])
  function observe() {
    const scroll = host.current
    if (Math.abs(scroll.scrollTop - watch.current) < 2) return
    watch.current = scroll.scrollTop
    const sections = Array.from(scroll.querySelectorAll('.bInstruction'))
    const line = scroll.getBoundingClientRect().top + Math.min(92, scroll.clientHeight * 0.23)
    const idx =
      scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 2
        ? places.length - 1
        : Math.max(
            0,
            sections.findIndex((el) => el.getBoundingClientRect().bottom > line),
          )
    const seen = places[idx]
    if (seen && seen !== current) {
      fromPage.current = seen
      select(seen)
    }
  }
  return (
    <div className="bReader">
      <div className="bReadBar">
        <BookOpenText size={16} />
        <strong>GSOP</strong>
        <span className="ct-reading" aria-label="본문 위치">
          작업 {places.indexOf(current) + 1} / {places.length}
        </span>
        <div className="push" />
        <Pick
          label="본문 단계 이동"
          items={stages.map((s) => ({ id: String(s.number), name: s.number + '단계 · ' + s.name }))}
          chosen={String(current.job.stageNo)}
          onChange={(v) => select(stages[Number(v) - 1].places[0])}
        />
      </div>
      {phone && <RunProgress />}
      <div className="bPaper" tabIndex={0} ref={host} onScroll={observe}>
        <div className="bPageText">
          <div className="bSynopsis">
            <strong>업무 목적</strong>
            <p>{proc.description}</p>
          </div>
          {stages.map((stage) => (
            <section className="bChapterPage" key={stage.id}>
              <h3>
                <em>{String(stage.number).padStart(2, '0')}</em>
                {stage.name}
              </h3>
              {stage.places.map((p) => (
                <Instruction
                  key={p.id}
                  p={p}
                  guide={guide}
                  select={select}
                  change={change}
                  active={p === current}
                />
              ))}
            </section>
          ))}
          <div className="bBookEnd">
            <Flag size={16} />
            <span>
              <b>완료 기준</b>
              {guide.finish}
            </span>
          </div>
          <button
            className="bText"
            onClick={() => {
              host.current.scrollTop = 0
              select(places[0])
            }}
          >
            처음으로
          </button>
        </div>
      </div>
    </div>
  )
}
