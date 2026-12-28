import { useState, useLayoutEffect, useRef } from 'react'
import {
  ArrowRight,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleDashed,
  FileText,
  GitBranch,
  GitMerge,
  Group,
  Layers,
  Search,
  X,
  UserRoundCheck,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { graphReachable } from '../../domain/graph/routing.js'
import { Insert101 } from './Sheet101.jsx'

export const distinct100 = (arr) => [...new Set(arr.filter(Boolean))]
export const joined100 = (job) => distinct100(job.incoming.map((x) => x.from)).length > 1
export function Outline100() {
  const { p, f, id, j, free: a, select, trial, pop, narrow, cardMode } = useFlow()
  const [query, search] = useState('')
  const [collapsed, collapse] = useState([])
  const rail = useRef(null)
  const mounted = useRef(false)
  const current = j?.job.id
  useLayoutEffect(() => {
    if (trial) {
      search('')
      const group = a.findGroup(current)?.id
      if (group) collapse((prev) => (prev.includes(group) ? prev.filter((k) => k !== group) : prev))
    }
  }, [!!trial, current])
  useLayoutEffect(() => {
    const first = !mounted.current
    mounted.current = true
    if (!a.multi && !query && current && (!first || current !== p.steps[0]?.key))
      rail.current
        ?.querySelector('.indexRow100.active100')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current, query, collapsed])
  const live = graphReachable(p)
  const shown = (k) =>
    !query ||
    [k.title, k.step.no, ...k.apis.map((a) => a.title)]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  function go(k) {
    if (a.pending) {
      a.connect(a.pending, k)
      return
    }
    if (a.multi) {
      a.toggle(k)
      return
    }
    a.unfold(k)
    select(k)
    requestAnimationFrame(() => a.commands.current.locate?.(k))
  }
  function item(z) {
    const key = z.id,
      joined = joined100(z),
      selected = a.multi ? a.selected.includes(key) : j?.job.id === key
    const Icon = !live.has(key)
      ? CircleDashed
      : z.route.mode === 'branch'
        ? GitBranch
        : joined
          ? GitMerge
          : z.apis.length
            ? Braces
            : UserRoundCheck
    return (
      <button
        key={key}
        data-tree={selected || undefined}
        className={'indexRow100' + (selected ? ' active100' : '') + (!live.has(key) ? ' orphan100' : '')}
        aria-pressed={selected}
        onClick={() => go(key)}
        title={
          z.title +
          (!live.has(key) ? ' · 미연결' : joined ? ' · 합류' : z.route.mode === 'branch' ? ' · 분기' : '')
        }
      >
        {a.multi ? (
          <i className="tick100">{selected && <Check size={14} />}</i>
        ) : (
          <span>{z.step.no}</span>
        )}
        <b>{z.title || '이름 없는 작업'}</b>
        <Icon size={14} />
      </button>
    )
  }
  return (
    <aside className="left79 outline100" aria-label="절차 구성">
      <header>
        <h2>절차 구성</h2>
        <button
          aria-label={narrow ? '목록 닫기' : collapsed.length ? '단계 다 펼치기' : '단계 다 접기'}
          onClick={() =>
            narrow ? pop(null) : collapse(collapsed.length ? [] : a.groups.map((g) => g.id))
          }
        >
          {narrow ? (
            <X size={16} />
          ) : a.groups.length ? (
            collapsed.length ? (
              <ChevronDown size={16} />
            ) : (
              <ChevronUp size={16} />
            )
          ) : null}
        </button>
      </header>
      <div className="railList100" ref={rail}>
        <button
          className={'indexInfo100' + (id === 'root' ? ' active100' : '')}
          onClick={() => select('root')}
          disabled={!!trial}
        >
          <FileText size={16} />
          절차 정보<small>작업 {f.jobs.length}개</small>
        </button>
        {f.jobs.length > 7 && (
          <label className="filter100">
            <Search size={14} />
            <input
              type="search"
              aria-label="작업 검색"
              placeholder="작업 또는 API 검색"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
        {!f.jobs.length && <p className="railEmpty100">작업을 추가하면 연결 순서대로 여기에 표시돼요.</p>}
        {p.stages.map((s, i) => {
          const g = a.groups.find((g) => g.parts.includes(s.key))
          const jobs = s.steps.map((t) => f.byJob[t.key].job).filter(shown)
          if (!jobs.length) return null
          const isClosed = g && !query && collapsed.includes(g.id)
          return (
            <section key={s.key} className={g ? 'groupIndex100' : 'looseIndex100'}>
              {g && (
                <div className="indexGroup100">
                  <button
                    aria-expanded={!isClosed}
                    title={g.name}
                    onClick={() =>
                      collapse((list) => (isClosed ? list.filter((k) => k !== g.id) : [...list, g.id]))
                    }
                  >
                    {isClosed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                    <b>{g.name}</b>
                    <small>{jobs.length}</small>
                  </button>
                  {a.editable && (
                    <button
                      title="단계 이름과 구성"
                      aria-label={g.name + ' 단계 관리'}
                      onClick={() => a.open('group', { group: g, keys: g.keys })}
                    >
                      <Group size={15} />
                    </button>
                  )}
                </div>
              )}
              {!isClosed && jobs.map(item)}
            </section>
          )
        })}
        {query && !f.jobs.some((x) => shown(x.job)) && (
          <p className="railEmpty100">검색 결과가 없어요.</p>
        )}
      </div>
      {a.editable && cardMode && !narrow && !!f.jobs.length && !a.multi && !a.pending && (
        <div className="railEntry102 inputHost102">
          <Insert101 mode="rail" />
        </div>
      )}
      {a.editable && (
        <div className="railTail100">
          <button
            className="railAdd100"
            onClick={() => (a.multi ? a.group() : a.startMulti())}
            disabled={!f.jobs.length || (a.multi && !a.selected.length)}
          >
            <Group size={15} />
            {a.multi ? '선택한 작업 묶기' : '단계로 묶기'}
          </button>
        </div>
      )}
    </aside>
  )
}
export function draw100(e) {
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData('application/ees-work', 'task')
}
export function Destinations100({ entry, f, pick, inPath }) {
  const { job: z } = entry
  const joined = joined100(z)
  const exits = z.exits.filter((a) => a.to || a.kind !== 'ok')
  const groups = new Map()
  for (const x of exits) {
    if (!groups.has(x.to)) groups.set(x.to, [])
    groups.get(x.to).push(x.text)
  }
  return (
    <div className="dest100">
      {joined && (
        <span className="merge100">
          <GitMerge size={13} />
          {distinct100(
            z.incoming.filter((x) => !inPath || inPath.includes(x.from)).map((x) => f.byJob[x.from].no),
          ).join(' · ')}
          에서 합류
        </span>
      )}
      {groups.size ? (
        [...groups].map(([to, text]) => {
          const dest = f.byJob[to]
          return (
            <button
              type="button"
              key={to || 'stop'}
              className={dest ? 'next100' : 'stop100'}
              onClick={() => dest && pick(to)}
              disabled={!dest}
            >
              <span>{text.join(' · ')}</span>
              <ArrowRight size={13} />
              <b>{dest ? dest.no + ' ' + dest.job.title : '종료'}</b>
            </button>
          )
        })
      ) : (
        <span className="done100">여기서 종료</span>
      )}
    </div>
  )
}
export function useGuidePath100(f, setReadTrace) {
  const [chosen, choose] = useState({})
  const [pathOnly, path] = useState(false)
  const pathKeys = []
  let here = f?.jobs[0]?.job.id
  while (here && !pathKeys.includes(here)) {
    pathKeys.push(here)
    const exits = f.byJob[here]?.job.exits || []
    here = (exits.find((x) => x.id === chosen[here]) || exits[0])?.to
  }
  const signature = pathKeys.join(',')
  useLayoutEffect(() => {
    setReadTrace(pathOnly ? pathKeys : null)
    return () => setReadTrace(null)
  }, [signature, pathOnly])
  const decision = f?.jobs.some((t) => t.job.exits.length > 1)

  return { decision, pathOnly, path, pathKeys, chosen, choose }
}
export function PathSwitch100({ route }) {
  const { pathOnly, path, decision } = route
  return decision ? (
    <label className="only100">
      <input type="checkbox" checked={pathOnly} onChange={(e) => path(e.target.checked)} />한 경로만 따라
      읽기
      {pathOnly && <small>{route.pathKeys.length}개 작업</small>}
    </label>
  ) : null
}
export function GuideExit100({ route, row, f, visit }) {
  const { pathOnly, pathKeys, chosen, choose } = route
  const k = row.job.id
  const exits = row.job.exits
  if (pathOnly && exits.length > 1)
    return (
      <label className="pickGS100">
        이 경우
        <select
          aria-label={row.job.title + ' 읽을 경로'}
          value={chosen[k] || exits[0].id}
          onChange={(e) => choose({ ...chosen, [k]: e.target.value })}
        >
          {exits.map((x) => (
            <option key={x.id} value={x.id}>
              {x.text} → {f.byJob[x.to]?.no || '종료'}
            </option>
          ))}
        </select>
      </label>
    )
  return <Destinations100 f={f} entry={row} pick={visit} inPath={pathOnly ? pathKeys : null} />
}
export function GSOP100() {
  const { p, doc, f, free: a, j, select } = useFlow()
  const active = graphReachable(p)
  const route = useGuidePath100(f, a.setReadTrace)
  const { pathOnly, pathKeys } = route
  const area = useRef(null)
  useLayoutEffect(() => {
    const entry = area.current?.querySelector('.current100')
    entry?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [j?.job.id])
  function visit(k) {
    a.unfold(k)
    select(k, 'main', true, true)
    requestAnimationFrame(() => a.commands.current.locate?.(k))
  }
  return (
    <div className="gsop100" ref={area}>
      <h3>{doc.title || '새 업무 절차'}</h3>
      <p>
        {p.steps.length
          ? '연결 순서대로 표시합니다. 분기에서는 해당하는 경로 하나만 진행합니다.'
          : '첫 작업을 추가하면 여기에 절차가 나타납니다.'}
      </p>
      <PathSwitch100 route={route} />
      {p.stages.map((s) => {
        const rows = s.steps.filter((t) => !pathOnly || pathKeys.includes(t.key))
        if (!rows.length) return null
        return (
          <section key={s.key}>
            {!s.loose100 && (
              <h4>
                <Layers size={14} />
                {s.name}
              </h4>
            )}
            {rows.map((t) => {
              const row = f.byJob[t.key]
              return (
                <article key={t.key} className={j?.job.id === t.key ? 'current100' : ''}>
                  <button onClick={() => visit(t.key)}>
                    <b>{t.no}</b>
                    <strong>{t.title}</strong>
                    <ChevronRight size={14} />
                  </button>
                  {!active.has(t.key) && <span className="warn100">미연결 · 실행에서 제외</span>}
                  {t.node.description && <p>{t.node.description}</p>}
                  {t.node.instructions && <p>{t.node.instructions}</p>}
                  {!!t.calls.length && (
                    <small>
                      <Braces size={13} />
                      {t.calls.map((c) => c.title).join(' → ')}
                    </small>
                  )}
                  {t.inputs
                    .filter((x) => x.src.result || x.src.input)
                    .map((x, i) => (
                      <small key={i}>
                        {x.label} ←{' '}
                        {x.src.result
                          ? f.byJob[x.src.result.job_id]?.job.title || '이전 결과'
                          : x.f?.in === 'file'
                            ? '파일 첨부'
                            : '직접 입력'}
                      </small>
                    ))}
                  <GuideExit100 route={route} row={row} f={f} visit={visit} />
                </article>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
