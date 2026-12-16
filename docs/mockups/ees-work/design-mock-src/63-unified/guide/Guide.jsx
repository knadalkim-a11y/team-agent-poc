import {
  GuideTrials,
  RunProgress,
  StepMark,
  TrialLauncher,
  StageProgress,
  ListProgress,
} from '../Continuity'
import { useRef, useState, useMemo, useEffect, useLayoutEffect } from 'react'
import {
  PanelLeft,
  Table2,
  ArrowUpDown,
  SlidersHorizontal,
  Star,
  Search,
  Network,
  FilePenLine,
  BookOpenText,
  PanelsTopLeft,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  Braces,
  UserRound,
  GitFork,
  X,
  FoldVertical,
  UnfoldVertical,
  CircleDot,
  Flag,
} from 'lucide-react'
import { knowledge as k, lenses } from '../knowledge.js'
import { categories } from '../model/plant.js'
import { topics } from '../model/business.js'
import { Icon, StarButton, SearchBox, useBox, Modal } from '../model/common'
import { useK, Pick, Purpose } from '../model/Kits'
import { RegisterButton } from '../model/Registration'
import { ProcIcon, NoResult } from '../model/Journey'
import {
  catalog,
  guideFor,
  focusOf,
  positionHits,
  emptyFilters,
  purposesOf,
  procedureSubjects,
} from './guide.js'
import { StepPanel, Reader } from './StepPanel'

function BookIndex({ rows, filters, apply, selected, pick, drafts, pins, searchRef, memory, drawer }) {
  const [filtersOpen, options] = useState(Boolean(filters.subject || filters.system))
  const [limit, more] = useState(30)
  const idx = rows.findIndex((row) => row.proc.id === selected)
  const list = useRef(null)
  const count = Math.max(limit, Math.ceil((idx + 1) / 30) * 30)
  const active = filters.saved || filters.subject || filters.system
  const update = (patch) => {
    more(30)
    apply({ ...filters, ...patch })
    list.current?.scrollTo(0, 0)
  }
  useLayoutEffect(() => {
    if (!list.current) return
    const current = list.current.querySelector('[aria-current=true]')
    if (!current) return
    const host = list.current
    if (memory.current.pid === selected) host.scrollTop = memory.current.offset || 0
    const a = current.getBoundingClientRect(),
      b = host.getBoundingClientRect()
    if (a.top < b.top || a.bottom > b.bottom) host.scrollTop += a.top - b.top - (b.height - a.height) * 0.45
  }, [selected, drawer])
  function match(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape' && filters.q) {
      e.stopPropagation()
      e.preventDefault()
      update({ q: '' })
    }
    if (e.key === 'Enter' && rows.length) {
      e.preventDefault()
      pick(rows[0])
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      list.current?.querySelector('button')?.focus()
    }
  }
  return (
    <aside aria-label="업무 절차 찾기" className="bIndex">
      <div className="bFind">
        <div className="bSearch">
          <SearchBox
            inputRef={searchRef}
            placeholder="절차, 작업, API 검색"
            value={filters.q}
            onKeyDown={match}
            shortcut="/"
            set={(q) => update({ q })}
          />
          <Icon
            label="상세 필터"
            active={Boolean(active || filtersOpen)}
            aria-expanded={filtersOpen}
            onClick={() => options(!filtersOpen)}
          >
            <SlidersHorizontal size={17} />
            {active && <i />}
          </Icon>
        </div>
        <div className="bPurposes" role="group" aria-label="업무 목적">
          {[{ id: '', name: '전체' }, ...Object.values(categories)].map((c) => (
            <button
              key={c.id}
              className={'kp-' + c.id}
              aria-pressed={filters.purpose === c.id}
              onClick={() => update({ purpose: c.id })}
            >
              {c.name}
            </button>
          ))}
        </div>
        {filtersOpen && (
          <div className="bFilters">
            <Pick
              label="시스템"
              items={lenses.system.groups}
              empty="모든 시스템"
              chosen={filters.system}
              onChange={(system) => update({ system })}
            />
            <Pick
              label="업무 대상"
              items={Object.values(topics).filter((topic) => procedureSubjects.has(topic.id))}
              empty="모든 업무 대상"
              chosen={filters.subject}
              onChange={(subject) => update({ subject })}
            />
            <button
              className="bOnly"
              aria-pressed={filters.saved}
              onClick={() => update({ saved: !filters.saved })}
            >
              <Star size={14} fill={filters.saved ? 'currentColor' : 'none'} /> 즐겨찾기만
            </button>
            <button className="text" onClick={() => update(emptyFilters)}>
              필터 초기화
            </button>
          </div>
        )}
        {active && !filtersOpen && (
          <button className="bApplied" onClick={() => update({ saved: false, system: '', subject: '' })}>
            {[filters.system, topics[filters.subject]?.name, filters.saved ? '즐겨찾기' : '']
              .filter(Boolean)
              .join(' · ')}
            <X size={14} />
          </button>
        )}
        <div className="bSort">
          <span aria-live="polite">
            {filters.q ? '검색 결과' : '업무 절차'} <strong className="counts">{rows.length}개</strong>
          </span>
          <button
            onClick={() => update({ sort: !filters.sort })}
            aria-label={filters.sort ? '기본 순서로 정렬' : '이름순으로 정렬'}
          >
            <ArrowUpDown size={13} />
            {filters.sort ? '이름순' : '기본순'}
          </button>
        </div>
      </div>
      <div
        className="bBooks"
        ref={list}
        onScroll={(e) => {
          memory.current.offset = e.currentTarget.scrollTop
          memory.current.pid = selected
        }}
        onKeyDown={(e) => {
          const back = e.key === 'ArrowUp'
          if (!back && e.key !== 'ArrowDown') return
          e.preventDefault()
          const neighbor = back ? e.target.previousElementSibling : e.target.nextElementSibling
          if (neighbor) neighbor.focus()
          else if (back) searchRef.current?.focus()
        }}
      >
        {rows.slice(0, count).map(({ proc, hit, subject }) => {
          const chosen = selected === proc.id
          return (
            <button
              key={proc.id}
              className={'bBook kp-' + proc.category}
              aria-current={chosen ? 'true' : undefined}
              data-book={proc.id}
              onClick={() => pick({ proc, hit })}
            >
              <ProcIcon proc={proc} size={18} />
              <span className="bBookName">
                <b>{proc.name}</b>
                {hit ? (
                  <small className="bMatch">
                    {hit.no} {hit.name}
                  </small>
                ) : (
                  <small>
                    {proc.system}
                    <i />
                    {proc.stages.length}단계
                    <i />
                    작업 {k.byProc[proc.id].length}개
                  </small>
                )}
                {subject && (
                  <small className={subject.status === 'candidate' ? 'bSuggested' : undefined}>
                    {subject.name} · {subject.role} · {subject.status === 'candidate' ? '후보' : '지정'}
                  </small>
                )}
                {drafts[proc.id] && <small>수정 중</small>}
                <ListProgress proc={proc} />
              </span>
              {pins.includes(proc.id) && (
                <Star className="bPin" size={14} fill="currentColor" aria-label="즐겨찾기" />
              )}
            </button>
          )
        })}
        {!rows.length && <NoResult reset={() => update(emptyFilters)} />}
        {rows.length > count && (
          <button className="btn outline bMore" onClick={() => more(count + 30)}>
            더 보기 · {count} / {rows.length}
            <ChevronDown size={14} />
          </button>
        )}
      </div>
    </aside>
  )
}

function StageIndex({ guide, current, select, reading, point, setPoint, phone }) {
  const nav = useK()
  // On short screens, prioritize a complete outline. The user can expand
  // any stage or all of them, independent of the selection.
  const [searching, find] = useState(false)
  const [term, search] = useState('')
  const [manualFold, setFold] = useState(null)
  const [root, space] = useBox()
  const closed = useMemo(() => {
    if (manualFold) return manualFold
    if (reading || term || guide.stages.length > 6 || !space.h) return []
    const overhead = guide.stages.length * (phone ? 54 : 39)
    let remaining = space.h - overhead - 10
    const cost = phone ? 45 : innerHeight <= 855 ? 30 : 31
    const pending = []
    const inOrder = [...guide.stages].sort(
      (a, b) => Math.abs(a.number - current.job.stageNo) - Math.abs(b.number - current.job.stageNo),
    )
    for (const stage of inOrder) {
      if (stage === inOrder[0] || remaining >= stage.places.length * cost)
        remaining -= stage.places.length * cost
      else pending.push(stage.id)
    }
    return pending
  }, [guide, phone, space.h, current, manualFold, reading, term])
  const fold = (next) => setFold(typeof next === 'function' ? next(closed) : next)
  const input = useRef(null)
  const { stages, places, gates } = guide
  const matches = useMemo(() => positionHits(guide, term), [guide, term])
  const found = new Set(matches.map((p) => p.job.id))
  const rows = stages.filter((s) => s.places.some((p) => found.has(p.job.id)))
  const shut = rows.some((s) => closed.includes(s.id))
  const jid = current.job.id
  useLayoutEffect(() => {
    setFold((list) =>
      list?.includes(current.job.stage) ? list.filter((s) => s !== current.job.stage) : list,
    )
    if (!found.has(jid)) search('')
  }, [jid])
  useLayoutEffect(() => {
    const host = root.current,
      active = host.querySelector('[aria-current=step]')
    if (!active) return
    const a = active.getBoundingClientRect(),
      bound = host.getBoundingClientRect()
    if (a.top < bound.top + 2 || a.bottom > bound.bottom - 2)
      host.scrollTop += a.top - bound.top - (bound.height - a.height) * 0.43
  }, [jid, reading, closed])
  function pick(p) {
    if (term) {
      search('')
      find(false)
      setFold(null)
    } else if (!manualFold && closed.length) setFold(closed)
    select(p)
  }
  function jump(stage) {
    const group = stages.find((s) => String(s.number) === stage)
    if (group) {
      fold((list) => list.filter((id) => id !== group.id))
      search('')
      find(false)
      select(group.places[0])
    }
  }
  const toggle = () => {
    find(!searching)
    search('')
    if (!searching) requestAnimationFrame(() => input.current?.focus())
  }
  return (
    <section className="bStageIndex" aria-label="단계와 작업">
      <div className="bStTop">
        <strong>절차 구성</strong>
        <small>
          {stages.length}단계 · 작업 {places.length}개
        </small>
        <div className="push" />
        <Icon label="절차 안에서 찾기" onClick={toggle} active={searching} aria-expanded={searching}>
          <Search size={16} />
        </Icon>
        <Icon
          label={shut ? '단계 모두 펼치기' : '단계 모두 접기'}
          disabled={!rows.length}
          onClick={() => fold(shut ? [] : rows.map((s) => s.id))}
        >
          {shut ? <UnfoldVertical size={16} /> : <FoldVertical size={16} />}
        </Icon>
      </div>
      <RunProgress />
      {(searching || stages.length > 6) && (
        <div className="bStageFind">
          {searching ? (
            <SearchBox
              inputRef={input}
              value={term}
              placeholder="단계 번호, 작업, API 검색"
              set={(q) => {
                search(q)
                fold([])
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && matches.length) {
                  search('')
                  find(false)
                  select(matches[0])
                }
                if (e.key === 'Escape') toggle()
              }}
            />
          ) : (
            <Pick
              chosen={String(current.job.stageNo)}
              label="단계 이동"
              items={stages.map((s) => ({ id: String(s.number), name: s.number + '단계 · ' + s.name }))}
              onChange={jump}
            />
          )}
          {term && <span role="status">{matches.length}개</span>}
        </div>
      )}
      <div className="bSpine" ref={root}>
        {rows.map((stage) => {
          const expanded = !closed.includes(stage.id)
          const here = stage.id === current.job.stage
          return (
            <section
              className={'bStation' + (here ? ' here' : '')}
              key={stage.id}
              data-stage={stage.number}
            >
              <h3>
                <button
                  aria-expanded={expanded}
                  onClick={() =>
                    fold(expanded ? [...closed, stage.id] : closed.filter((id) => id !== stage.id))
                  }
                >
                  <span className="bMedal">{String(stage.number).padStart(2, '0')}</span>
                  <b>{stage.name}</b>
                  {!expanded && <StageProgress stage={stage} />}
                  <ChevronDown className="bFold" size={15} />
                </button>
              </h3>
              {expanded && (
                <div className="bStops">
                  {stage.places
                    .filter((p) => found.has(p.job.id))
                    .map((p) => {
                      const { job, tid } = p
                      const active = jid === job.id
                      const Mark = tid ? Braces : UserRound
                      const port = gates.find((g) => g.job === job.id)
                      const toward = current.inputs.some((i) => i.from?.job.id === job.id)
                      const away = current.consumers.some((c) => c.to.id === job.id)
                      return (
                        <button
                          key={job.id}
                          data-place={job.id}
                          aria-current={active ? 'step' : undefined}
                          className={[
                            'bStop',
                            active ? 'chosen' : '',
                            point === job.id ? 'related' : '',
                            toward ? 'upstream' : away ? 'downstream' : '',
                          ].join(' ')}
                          onClick={() => pick(p)}
                          onFocus={() => setPoint(job.id)}
                          onBlur={() => setPoint('')}
                          onMouseEnter={() => setPoint(job.id)}
                          onMouseLeave={() => setPoint('')}
                        >
                          <span className="bNo">{job.no}</span>
                          <b>{job.name}</b>
                          <StepMark place={p} />
                          {port && (
                            <span className="bFork" title={port.condition}>
                              <GitFork size={14} />
                              <span>인계</span>
                            </span>
                          )}
                          <span
                            className={tid ? 'bAuto' : 'bHuman'}
                            title={tid ? k.tasks[tid].operation.name : '담당자 작업'}
                          >
                            <Mark size={16} />
                            <span className="bSr">{tid ? 'API' : '담당자'}</span>
                          </span>
                          {active && <ChevronRight className="bEnd" size={15} />}
                        </button>
                      )
                    })}
                </div>
              )}
            </section>
          )
        })}
        {!rows.length && (
          <div className="bZero">
            일치하는 작업이 없습니다.
            <button className="text" onClick={() => search('')}>
              검색 지우기
            </button>
          </div>
        )}
      </div>
      <footer className="bKey">
        <span>
          <Braces size={14} />
          API 작업
        </span>
        <span>
          <UserRound size={14} />
          담당자
        </span>
        <button onClick={() => nav.outline(guide.proc.id, current.job.id)}>
          <Network size={14} />
          단계 그래프
        </button>
      </footer>
    </section>
  )
}
function Chapter({ guide, current, reading, select, change, pins, togglePin, phone, drafts, explicit }) {
  const nav = useK()
  const [hover, point] = useState('')
  const { proc, start, finish } = guide
  const secondary = purposesOf(proc).filter((id) => id !== proc.category)
  const jid = current.job.id
  const direct = useRef(null)
  const panelProps = {
    guide,
    current,
    select: (p) => {
      if (reading && p === current && direct.current) direct.current()
      else select(p)
    },
    point: hover,
    setPoint: point,
    phone,
  }
  const read = () => {
    if (!reading) change(proc.id, explicit ? jid : guide.places[0].job.id, true)
    else change(proc.id, jid, false)
  }
  return (
    <article className={'bChapter kp-' + proc.category + (reading ? ' reading' : '')}>
      <header className="bHeadline">
        <div className="bHeadlineTop">
          <div className="bMeta">
            <Purpose id={proc.category} />
            {secondary.length > 0 && (
              <span className="bMorePurposes">
                {secondary.map((id) => categories[id].name).join(' · ')}
              </span>
            )}
            <span>{proc.system}</span>
            <i />
            <span title={guide.roles.map((r) => r.name + ' · ' + r.role).join(' / ')}>
              {guide.roles[0]?.name}
              {guide.roles[0]?.status === 'candidate' && ' 후보'}
              {guide.roles.length > 1 && ' 외 ' + (guide.roles.length - 1)}
            </span>
            <i />
            <span>게시 {proc.version}판</span>
            <button className="bFlowLink" onClick={() => nav.home(proc.id)}>
              <GitFork size={14} /> 업무 흐름
            </button>
            {drafts[proc.id] && <span className="draft">수정 중</span>}
          </div>
          <div className="bActions">
            <TrialLauncher proc={proc} />
            <Icon label="업무 지도에서 보기" onClick={() => nav.openMap(current)}>
              <Network size={17} />
            </Icon>
            <Icon label="절차 편집" onClick={() => nav.edit(proc.id, jid)}>
              <FilePenLine size={17} />
            </Icon>
            <button className={'btn bRead ' + (reading ? 'primary' : 'outline')} onClick={read}>
              {reading ? (
                <>
                  <PanelsTopLeft size={16} />
                  작업 보기
                </>
              ) : (
                <>
                  <BookOpenText size={16} />
                  GSOP 읽기
                </>
              )}
            </button>
          </div>
        </div>
        <div className="bTitle">
          <h2>{proc.name}</h2>
          <StarButton node={proc} {...{ pins, togglePin }} />
        </div>
        <div className="bCriteria">
          <span>
            <CircleDot size={14} />
            <b>시작</b>
            {start}
          </span>
          <ArrowRight size={14} />
          <span>
            <Flag size={14} />
            <b>완료</b>
            {finish}
          </span>
        </div>
      </header>
      <div className="bWork">
        {(!reading || !phone) && <StageIndex {...panelProps} reading={reading} />}
        {reading ? (
          <Reader {...panelProps} change={change} direct={direct} />
        ) : !phone ? (
          <StepPanel {...panelProps} />
        ) : null}
      </div>
    </article>
  )
}

export default function Guide({
  pid,
  jid,
  reading,
  memory,
  menu,
  pins,
  togglePin,
  drafts,
  draft,
  setDraft,
  openTable,
  change,
}) {
  const nav = useK()
  const [area, box] = useBox()
  const [hidden, hide] = useState(memory.current.hide || false)
  const [index, openIndex] = useState(false)
  const [filters, set] = useState(memory.current.filters || emptyFilters)
  const searchRef = useRef(null)
  const rows = useMemo(() => catalog(filters, pins), [filters, pins])
  useEffect(() => {
    if (filters.saved && rows.length && !rows.some((r) => r.proc.id === pid) && !drawer)
      change(rows[0].proc.id, rows[0].hit?.id, reading, true)
  }, [pins])
  const currentProc = useMemo(() => guideFor(pid), [pid])
  const focus = focusOf(currentProc, jid)
  const width = box.w || innerWidth
  const phone = width < 705
  const drawer = width < 1005
  const hasIndex = !drawer && !hidden
  const [lastMobile, last] = useState('')
  const mobileCurrent = phone && jid && !reading
  const current = phone && !jid && lastMobile ? focusOf(currentProc, lastMobile) : focus
  const showMobile = mobileCurrent && !index
  useEffect(() => {
    memory.current.filters = filters
    memory.current.hide = hidden
  }, [filters, hidden])
  useEffect(() => {
    if (filters !== emptyFilters && !rows.some((r) => r.proc.id === pid)) set(emptyFilters)
    last('')
  }, [pid])
  useEffect(() => {
    if (hasIndex) openIndex(false)
  }, [hasIndex])
  function choose({ proc, hit }) {
    openIndex(false)
    const pos = hit?.id || (reading ? (proc.id === pid ? current.job.id : k.byProc[proc.id][0].job.id) : '')
    change(proc.id, pos, reading)
  }
  function apply(next) {
    set(next)
    const filtered = catalog(next, pins)
    if (!drawer && filtered.length) {
      const active = filtered.find((e) => e.proc.id === pid)
      const chosen = next.q ? filtered[0] : active || filtered[0]
      const item = chosen.hit?.id || (chosen.proc.id === pid && !next.q ? jid : '')
      if (chosen.proc.id !== pid || item !== (jid || '')) change(chosen.proc.id, item, reading, true)
    }
  }
  const search = () => {
    if (drawer) openIndex(true)
    else hide(false)
    requestAnimationFrame(() => searchRef.current?.focus())
  }
  useEffect(() => {
    const key = (e) => {
      if (
        e.key !== '/' ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        document.querySelector('dialog[open]') ||
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return
      e.preventDefault()
      search()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [drawer])
  const select = (p) => {
    if (p) change(pid, p.job.id, reading, Boolean(jid) && Boolean(reading || phone))
  }
  const closeDetail = () => {
    last(jid)
    change(pid, '', false, true)
  }
  const listProps = {
    rows,
    filters,
    apply,
    pick: choose,
    selected: pid,
    searchRef,
    pins,
    memory,
    drafts,
    drawer,
  }
  return (
    <GuideTrials proc={currentProc.proc}>
      <div className="view library bLibrary" ref={area}>
        <header className="bar bTop">
          <Icon className="menuSwitch" label="사이드바 열기 및 접기" onClick={menu}>
            <PanelLeft size={19} />
          </Icon>
          <span className="sep" />
          <h1>업무 절차</h1>
          {drawer ? (
            <button className="bLookup btn outline" onClick={() => openIndex(true)}>
              <Search size={16} />
              절차 찾기
            </button>
          ) : (
            <Icon
              label={hasIndex ? '절차 목록 접기' : '절차 목록 열기'}
              onClick={() => hide(!hidden)}
              active={!hasIndex}
            >
              {hasIndex ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
            </Icon>
          )}
          <div className="push" />
          <button className="bTable btn" aria-label="표 보기" title="표 보기" onClick={openTable}>
            <Table2 size={16} />
            <span>표 보기</span>
          </button>
          <RegisterButton fromTool={false} {...{ draft, setDraft }} />
        </header>
        {draft && (
          <div className="kPending bPending">
            <span>
              <b>등록 초안</b>
              {draft.form.name}
            </span>
            <button
              className="text"
              onClick={() => {
                setDraft(null)
                nav.notify('등록 초안을 지웠습니다.', () => setDraft(draft))
              }}
            >
              지우기
            </button>
          </div>
        )}
        <div
          className={
            'bColumns' +
            (hasIndex ? ' indexed' : '') +
            (phone ? ' bPhone' : '') +
            (drawer ? ' compactBook' : '')
          }
        >
          {hasIndex && <BookIndex {...listProps} />}
          {hasIndex && !rows.length ? (
            <div className="bNoHit">
              <NoResult reset={() => apply(emptyFilters)}>선택한 조건에 맞는 절차가 없습니다.</NoResult>
            </div>
          ) : (
            <Chapter
              key={pid}
              explicit={Boolean(jid || lastMobile)}
              guide={currentProc}
              {...{ current, reading, select, change, pins, togglePin, phone, drafts }}
            />
          )}
        </div>
        {drawer && index && (
          <Modal title="절차 찾기" close={() => openIndex(false)} className="bDrawer bIndexSheet">
            <BookIndex {...listProps} />
          </Modal>
        )}
        {showMobile && (
          <Modal title="작업 안내" close={closeDetail} className="bDrawer bDetailSheet">
            <StepPanel
              guide={currentProc}
              current={current}
              select={select}
              phone={true}
              point=""
              setPoint={() => {}}
            />
          </Modal>
        )}
      </div>
    </GuideTrials>
  )
}
