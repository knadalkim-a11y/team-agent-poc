import { useMemo, useState, useEffect, useRef } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Braces,
  BookOpen,
  PanelLeft,
  X,
  Network,
  History,
  CornerDownRight,
  Check,
} from 'lucide-react'
import { apiOf } from './model'
import { traceImpact } from './traceImpact.js'
import { directory } from './directory'
import { PageSlice } from './Relations'
import { Icon, Shape } from './common'

import { categories } from './plant'
import { Purpose } from './Kits'
function Wires({ host, links, near }) {
  const [paths, draw] = useState([])
  useEffect(() => {
    const scope = host.current
    const cards = [...scope.querySelectorAll('[data-affected]')]
    const measure = () => {
      const box = scope.getBoundingClientRect()
      const coords = Object.fromEntries(
        cards.map((card) => [card.dataset.affected, card.getBoundingClientRect()]),
      )
      draw(
        links.map(({ from, to }) => {
          const left = coords[from.id],
            right = coords[to.id]
          const x = left.right - box.x,
            y = left.top + left.height / 2 - box.y
          const end = right.left - box.x,
            ey = right.top + right.height / 2 - box.y
          if (end <= x) return null
          const dx = (end - x) * 0.52
          return (
            'M ' +
            x +
            ' ' +
            y +
            ' C ' +
            (x + dx) +
            ' ' +
            y +
            ' ' +
            (end - dx) +
            ' ' +
            ey +
            ' ' +
            (end - 5) +
            ' ' +
            ey
          )
        }),
      )
    }
    const update = new ResizeObserver(measure)
    for (const el of [scope, ...cards]) update.observe(el)
    measure()
    return () => update.disconnect()
  }, [host, links])
  return (
    <svg aria-hidden="true" className="traceWires" width="100%" height="100%">
      <defs>
        {['direct', 'possible'].map((type) => (
          <marker
            key={type}
            id={'end-' + type}
            markerWidth="7"
            markerHeight="7"
            refX="5"
            refY="3.5"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <path className={type} d="M0 0L7 3.5 0 7Z" />
          </marker>
        ))}
      </defs>
      {paths.map((d, i) => {
        const rel = links[i],
          type = rel.depth === 1 ? 'direct' : 'possible'
        return (
          d && (
            <path
              key={i}
              d={d}
              className={type + (near && !near.has(rel.to.id) ? ' quiet' : '')}
              markerEnd={'url(#end-' + type + ')'}
            />
          )
        )
      })}
    </svg>
  )
}
function DependencyView({ field, focus, openEditor }) {
  const host = useRef(null)
  const [hot, set] = useState('')
  const { links, columns, proc } = focus
  const near = useMemo(() => {
    if (!hot) return null
    const related = new Set([hot])
    for (const backward of [true, false]) {
      const stack = [hot],
        seen = new Set(stack)
      for (const id of stack) {
        for (const row of links) {
          const a = backward ? row.to : row.from,
            b = backward ? row.from : row.to
          if (a.id === id && !seen.has(b.id)) {
            stack.push(b.id)
            seen.add(b.id)
            related.add(b.id)
          }
        }
      }
    }
    return related
  }, [hot, links])
  return (
    <div className="chainArea">
      <div
        className={'chainGrid ' + (columns.length === 4 ? 'longChain' : '')}
        ref={host}
        style={{ '--columns': columns.length }}
      >
        <Wires {...{ host, links, near }} />
        {columns.map((jobs, i) => (
          <section
            key={i}
            className={'chainLane ' + (i === 0 ? 'origin' : i === 1 ? 'direct' : 'possible')}
          >
            <h3>
              <i />
              {i === 0
                ? '출력 작업'
                : i === 1
                  ? '직접 사용'
                  : '후속 검토' + (columns.length > 3 ? ' · ' + (i - 1) : '')}
              <small>{jobs.length}</small>
            </h3>
            <div className="chainCells">
              {jobs.map((job) => {
                const api = apiOf(job),
                  source = links.filter((r) => r.to.id === job.id)
                return (
                  <button
                    data-affected={job.id}
                    key={job.id}
                    onFocus={() => set(job.id)}
                    onBlur={() => set('')}
                    onPointerEnter={() => set(job.id)}
                    onPointerLeave={() => set('')}
                    onClick={() => openEditor(proc.id, job.id, source[0]?.input)}
                    className={'traceJob ' + (near && !near.has(job.id) ? 'quiet' : '')}
                    title={job.no + ' ' + job.name + ' 열기'}
                  >
                    <span className="jobContext">
                      <span>{job.no}</span>
                      {job.stageName}
                      <ArrowUpRight size={14} />
                    </span>
                    <b>{job.name}</b>
                    <span className="endpoint">
                      <Braces size={13} />
                      {api.name}
                    </span>
                    <span className="fieldPair">
                      {i === 0 ? (
                        <>
                          <span>결과 필드</span>
                          <code>{field.key}</code>
                        </>
                      ) : (
                        source.map((r) => (
                          <span key={r.input} className="transfer">
                            <span>
                              {r.from.no} 결과 <code>{r.key}</code>
                            </span>
                            <span>
                              <CornerDownRight size={14} />
                              입력 <code>{r.input}</code>
                            </span>
                          </span>
                        ))
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
function ImpactList({ trace, focus, choose, onMap, close }) {
  const { field, cases } = trace
  const api = directory.index[field.api]
  return (
    <aside className={'info impactList ' + (close ? 'sheet expanded' : '')} aria-label="영향 절차">
      <header className="dockHeader">
        <b>결과 필드</b>
        {close && (
          <Icon label="절차 선택 닫기" onClick={close}>
            <X size={18} />
          </Icon>
        )}
      </header>
      <div className="dockScroll">
        <div className="summary field">
          <button className="sourceJump" onClick={() => onMap(field.api)}>
            <Braces size={15} />
            {api.name}
            <ChevronRight size={14} />
          </button>
          <h2>{field.name}</h2>
          <code className="codeName">
            {field.key}　{field.type}
          </code>
          <div className="sample">
            예시 값 <code>{field.example}</code>
          </div>
          <button className="btn outline full" onClick={() => onMap(field.id)}>
            <Network size={15} />
            지도에서 보기
          </button>
        </div>
        <div className="investigate">
          <h3>
            사용 절차 <span>{cases.length}</span>
          </h3>
          <p>
            총 {trace.direct}개 작업이 이 값을 입력으로 사용합니다.
            {trace.review > 0 && ' 후속 작업 ' + trace.review + '개도 확인해 보세요.'}
          </p>
          <PageSlice
            items={cases}
            filter={(c) => c.proc.name + ' ' + c.proc.system + ' ' + categories[c.proc.category].name}
            placeholder="절차 검색"
            limit={8}
            render={(c) => (
              <button
                className={'impactOption ' + (focus === c ? 'chosen' : '')}
                key={c.proc.id}
                onClick={() => choose(c)}
                aria-pressed={focus === c}
              >
                <Shape node={c.proc} size={16} />
                <span>
                  <b>{c.proc.name}</b>
                  <small>
                    {categories[c.proc.category].name} · 직접 사용 {c.targets.length}개
                    {c.review.length > 0 && ' · 후속 검토 ' + c.review.length + '개'}
                  </small>
                </span>
                {focus === c ? <Check size={16} /> : <ChevronRight size={15} />}
              </button>
            )}
          />
        </div>
      </div>
    </aside>
  )
}
export default function Impact({ field, procedure, menu, openEditor, onMap, close, w, visit, openRun }) {
  const trace = useMemo(() => traceImpact(directory, field), [field])
  const focus = trace.cases.find((c) => c.proc.id === procedure) || trace.cases[0]
  const { proc } = focus
  const [list, show] = useState(false)
  const small = w < 1020
  function choose(c) {
    visit(c.proc.id)
    show(false)
  }
  return (
    <div className="view impactView">
      <header className="bar">
        <Icon className="menuSwitch" label="사이드바 열기 및 접기" onClick={menu}>
          <PanelLeft size={18} />
        </Icon>
        <span className="sep" />
        <Icon label="이전 화면" onClick={close}>
          <ArrowLeft size={18} />
        </Icon>
        <h1>영향 범위</h1>
        <ChevronRight className="softArrow" size={15} />
        <strong>{field.name}</strong>
        <div className="push" />
        <span className="revisionNote">등록된 절차 기준</span>
        {proc.id === 'shift' && (
          <button
            className="btn outline openRun"
            title="실행 기록 예시 열기"
            aria-label="실행 기록 예시 열기"
            onClick={() => openRun('alert')}
          >
            <History size={16} />
            <span>실행 기록 예시</span>
          </button>
        )}
      </header>
      <div className="mapBody">
        <section className="impactCanvas" aria-label="작업별 입력 연결">
          <div className="traceTitle">
            <div>
              {small ? (
                <button onClick={() => show(true)} className="procChoser">
                  {proc.name}
                  <ChevronDown size={17} />
                </button>
              ) : (
                <h2>{proc.name}</h2>
              )}
              <p>
                {small ? (
                  categories[proc.category].name
                ) : (
                  <>
                    <Purpose id={proc.category} compact />
                    <i />
                    {proc.system}
                  </>
                )}{' '}
                <i /> v{proc.version} <i /> 직접 사용 {focus.targets.length}개 <i /> 후속 검토{' '}
                {focus.review.length}개
              </p>
            </div>
            <div className="push" />
            {small ? (
              <button className="btn outline" onClick={() => show(true)}>
                절차 {trace.cases.length}개
              </button>
            ) : (
              <button className="btn outline" onClick={() => openEditor(proc.id, focus.roots[0].id)}>
                <BookOpen size={15} />
                절차 열기
              </button>
            )}
          </div>
          <DependencyView key={proc.id} {...{ field, focus, openEditor }} />
          <div className="traceFooter">
            <div>
              <i />
              {field.name} 값을 직접 받는 작업
            </div>
            {!!focus.review.length && (
              <div>
                <i className="indirect" />
                중간 작업의 결과를 사용해 영향 확인이 필요한 작업
              </div>
            )}
          </div>
        </section>
        {small && list && (
          <button className="navShade" aria-label="절차 목록 닫기" onClick={() => show(false)} />
        )}
        {(!small || list) && (
          <ImpactList {...{ trace, focus, choose, onMap }} close={small ? () => show(false) : null} />
        )}
      </div>
    </div>
  )
}
