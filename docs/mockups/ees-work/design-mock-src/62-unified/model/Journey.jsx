import {MapHeader} from '../Workspace.jsx'
import { useState, useRef, useEffect, useMemo, Fragment } from 'react'
import {
  ScanLine,
  Network,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  FilePenLine,
  Layers,
  PanelLeft,
  Maximize2,
  Minimize2,
  Route,
  Star,
  Braces,
  UserRound,
  LayoutList,
  SlidersHorizontal,
  Map,
  History,
  SearchX,
  ArrowLeft,
  ChevronLeft,
  GitFork,
  ArrowDown,
  CornerDownRight,
  Boxes,
} from 'lucide-react'
import { knowledge as k, lenses } from '../knowledge.js'
import { categories } from './plant'
import {
  limits,
  related,
  routeViews,
  rules,
  overviewRows,
  allRoutes,
  ruleFor,
  trackFor,
  dispatch,
  browse,
  topics,
  rolesOf,
} from './business'
import { Icon, pictures, iconSet, StarButton, Modal, SearchBox, useBox } from './common'
import { useK, Pick, Purpose, purposeIcons } from './Kits'
import { RegisterButton } from './Registration'

const groups = Object.values(categories)
export function useSearch() {
  const input = useRef(null)
  useEffect(() => {
    function key(e) {
      if (
        e.key === '/' &&
        !e.isComposing &&
        !e.altKey &&
        !e.metaKey &&
        !e.ctrlKey &&
        !document.querySelector('dialog[open]') &&
        !e.target.closest('input,select,textarea,[contenteditable]')
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  return input
}
export function ProcIcon({ proc, size = 18 }) {
  const Symbol = iconSet[proc.id] || pictures[proc.area] || Layers
  return (
    <span className={'jGlyph kp-' + proc.category}>
      <Symbol size={size} strokeWidth={1.85} />
    </span>
  )
}
export const stats = (p) => p.stages.length + '단계 · 작업 ' + k.byProc[p.id].length + '개'
export function NoResult({ reset, children = null }) {
  return (
    <div className="jNone">
      <SearchX size={26} />
      <b>{children || '조건에 맞는 절차가 없습니다.'}</b>
      <button className="text" onClick={reset}>
        검색 조건 초기화
      </button>
    </div>
  )
}
export function GateButton({ gate, from, graphView = false }) {
  const nav = useK()
  const next = from === gate.from
  return (
    <button
      className="jGateLink"
      onClick={() => (graphView ? nav.showEdge(gate) : nav.handoff(trackFor(gate.from, gate.to).id, from))}
    >
      <span className="jGateIcon">
        <GitFork size={17} />
      </span>
      <span>
        <b>{gate.condition}</b>
        <small>
          {next ? '다음 절차' : '이전 절차'} · {k.procs[next ? gate.to : gate.from].name}
        </small>
      </span>
      <ChevronRight size={16} />
    </button>
  )
}
export function Boundary({ proc }) {
  const { start, finish } = limits(proc)
  return (
    <dl className="jLimits">
      <div>
        <dt>시작</dt>
        <dd>{start}</dd>
      </div>
      <div>
        <dt>완료</dt>
        <dd>{finish}</dd>
      </div>
    </dl>
  )
}
export function Preview({
  proc,
  hit,
  pins,
  togglePin,
  track,
  graphView = false,
  extra = null,
  openItem = null,
}) {
  const nav = useK()
  const def = proc.id === 'shift' ? 1 : 0
  const [expanded, toggle] = useState([hit?.stage || proc.stages[def].id])
  const gates = related(proc.id).filter((r) => r.from === proc.id)
  const focus = useRef(null)
  const all = expanded.length === proc.stages.length
  useEffect(() => {
    if (hit && focus.current) focus.current.scrollIntoView({ block: 'nearest' })
  }, [hit])
  return (
    <div className="jPreview" data-preview={proc.id}>
      <div className="jPreviewTitle">
        <div className="jEyebrow">
          <Purpose id={proc.category} />
          <span>{proc.system}</span>
          <span>v{proc.version}</span>
          <div className="push" />
          <StarButton node={proc} {...{ pins, togglePin }} />
        </div>
        <h2>{proc.name}</h2>
        <p>{proc.description}</p>
        {extra}
        <div className="jGo">
          <button className="btn primary jOpen" onClick={() => nav.work(proc.id, hit?.id)}>
            <BookOpen size={16} />
            {hit ? '일치하는 작업 열기' : '절차 열기'}
          </button>
          {graphView ? (
            <button className="btn outline rSplit" onClick={() => openItem(undefined)}>
              <Network size={16} />
              단계 그래프
            </button>
          ) : (
            <Icon className="jEditIcon" label={proc.name + ' 편집'} onClick={() => nav.edit(proc.id)}>
              <FilePenLine size={17} />
            </Icon>
          )}
        </div>
      </div>
      <section className="jOutline">
        <div className="jMiniHead">
          <h3>절차 구성</h3>
          <span>{stats(proc)}</span>
          <div className="push" />
          <button className="jLink" onClick={() => toggle(all ? [] : proc.stages.map((s) => s.id))}>
            {all ? '모두 접기' : '모두 펼치기'}
          </button>
        </div>
        {proc.stages.map((s, i) => {
          const open = expanded.includes(s.id)
          return (
            <div key={s.id} className={'jMiniStage ' + (open ? 'on' : '')}>
              <button
                className="jMiniStageBtn"
                aria-expanded={open}
                onClick={() => toggle(open ? expanded.filter((v) => v !== s.id) : [...expanded, s.id])}
              >
                <span className="jIndex">{i + 1}</span>
                <b>{s.name}</b>
                <span className="jMiniCount">작업 {s.jobs.length}</span>
                <ChevronDown size={15} />
              </button>
              {open && (
                <div className="jMiniJobs">
                  {s.jobs.map((job, j) => {
                    const matched = hit?.id === job.id
                    const Mark = job.api ? Braces : UserRound
                    return (
                      <button
                        key={job.id}
                        data-job={job.id}
                        ref={matched ? focus : undefined}
                        className={matched ? 'hit' : ''}
                        onClick={() => (graphView ? openItem(job.id) : nav.work(proc.id, job.id))}
                      >
                        <span>
                          {i + 1}.{j + 1}
                        </span>
                        <b>{job.name}</b>
                        <Mark size={15} aria-label={job.api ? 'API' : '담당자'} />
                        <ChevronRight size={13} />
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </section>
      {gates.length > 0 && (
        <section className="jMiniMore">
          <h3>인계 조건</h3>
          {gates.map((g) => (
            <GateButton key={g.id} gate={g} from={proc.id} graphView={graphView} />
          ))}
          {track && proc.id === 'shift' && (
            <button className="jLink" onClick={() => nav.record('requested')}>
              <History size={15} /> 인계 기록 보기
            </button>
          )}
        </section>
      )}
      <section className="jMiniMore">
        <h3>시작과 완료 기준</h3>
        <Boundary proc={proc} />
      </section>
      <section className="jMiniMore">
        <h3>업무 대상</h3>
        {rolesOf(proc).map((t) => (
          <button
            key={t.id}
            className="jRole"
            onClick={() => (graphView ? nav.byTopic(t.id, proc.id) : nav.subject(t.id))}
          >
            {t.name}
            <span>{t.role}</span>
            <ChevronRight size={15} />
          </button>
        ))}
      </section>
    </div>
  )
}
function Tree({ purpose, rows, amount, selected, choose, showAll }) {
  const Icon = purposeIcons[purpose.id]
  let shown = rows.slice(0, amount)
  const active = rows.find((r) => r.proc.id === selected)
  if (active && !shown.includes(active)) shown = [...shown.slice(0, amount - 1), active]
  return (
    <section className={'jTree kp-' + purpose.id} data-tree={purpose.id}>
      <button className="jRoot" onClick={() => showAll(purpose.id)} disabled={!rows.length}>
        <span>
          <Icon size={21} strokeWidth={2.1} />
        </span>
        <h2>{purpose.name}</h2>
        <b>{rows.length}</b>
        <ChevronRight size={16} />
      </button>
      <div className="jBranches">
        {shown.map(({ proc, hit }) => (
          <div className="jTwig" key={proc.id}>
            <button
              className="jNode"
              data-pid={proc.id}
              aria-pressed={proc.id === selected}
              onClick={() => choose(proc.id)}
              title={proc.name}
            >
              <ProcIcon proc={proc} />
              <span className="jNodeMeta">
                <b>{proc.name}</b>
                <small>
                  {hit ? (
                    <>
                      <CornerDownRight size={12} />
                      {hit.no} {hit.name}
                    </>
                  ) : (
                    <>
                      {proc.system} <i /> {stats(proc)}
                    </>
                  )}
                </small>
              </span>
            </button>
          </div>
        ))}
        {rows.length > shown.length && (
          <div className="jTwig jTail">
            <button className="jAll" onClick={() => showAll(purpose.id)}>
              전체 {rows.length}개 보기
            </button>
          </div>
        )}
        {!rows.length && (
          <div className="jTwig jTail">
            <span>해당 절차 없음</span>
          </div>
        )}
      </div>
    </section>
  )
}
const pageLength = 20
function AllRows({ rows, purpose, selected, choose, change, page, setPage }) {
  const nav = useK()
  const limit = pageLength
  const scroll = useRef(null)
  const current = page
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [current, rows])
  return (
    <div className="jResults">
      <div className="jResultHeader">
        <button className="jLink" onClick={() => change('')}>
          <ChevronLeft size={16} />
          목적별 지도
        </button>
        <span className="sep" />
        <Pick
          label="목록 업무 목적"
          items={groups}
          chosen={purpose}
          empty="모든 목적"
          onChange={(v) => change(v || 'all')}
        />
        <b>{rows.length}개</b>
        <div className="push" />
        <span className="jPages">
          <Icon label="이전 목록" disabled={!current} onClick={() => setPage(current - 1)}>
            <ChevronLeft size={15} />
          </Icon>
          {current + 1} / {Math.ceil(rows.length / limit)}
          <Icon
            label="다음 목록"
            disabled={(current + 1) * limit >= rows.length}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={15} />
          </Icon>
        </span>
      </div>
      <div className="jResultList" ref={scroll}>
        {rows.slice(current * limit, (current + 1) * limit).map(({ proc, hit }) => (
          <div className="jSearchItem" key={proc.id}>
            <button data-pid={proc.id} aria-pressed={selected === proc.id} onClick={() => choose(proc.id)}>
              <Purpose compact id={proc.category} />
              <span>
                <b>{proc.name}</b>
                <small>{hit ? hit.no + ' ' + hit.name : proc.system + ' · ' + stats(proc)}</small>
              </span>
              <span>
                {rolesOf(proc)
                  .map((t) => t.name)
                  .join(' · ')}
              </span>
            </button>
            <Icon label={proc.name + ' 바로 열기'} onClick={() => nav.work(proc.id, hit?.id)}>
              <BookOpen size={16} />
            </Icon>
          </div>
        ))}
      </div>
    </div>
  )
}
function PathView({ track, pid, choose }) {
  const nav = useK()
  return (
    <div className="jHand">
      <div className="jPathHead">
        <Pick
          label="인계 경로 선택"
          chosen={track.id}
          onChange={(key) =>
            nav.handoff(key, key === 'all' ? pid : routeViews.find((t) => t.id === key).steps[1])
          }
          items={routeViews}
        />
        <span>담당자 판단에 따라 연결할 수 있는 절차입니다.</span>
      </div>
      <div className="jPath">
        {track.steps.map((key, i) => {
          const proc = k.procs[key]
          const gate = ruleFor(key, track.steps[i + 1])
          const item = gate && k.byProc[key].find((p) => p.job.id === gate.job).job
          return (
            <Fragment key={key}>
              <button
                className={'jStation kp-' + proc.category}
                aria-pressed={key === pid}
                data-pid={key}
                onClick={() => choose(key)}
              >
                <ProcIcon proc={proc} size={21} />
                <span>
                  <Purpose compact id={proc.category} />
                  <b>{proc.name}</b>
                </span>
                <small>
                  {proc.system} · {stats(proc)}
                </small>
                <ChevronRight size={17} />
              </button>
              {gate && (
                <div className="jBridge">
                  <div className="jConnector">
                    <span />
                    <ArrowDown size={17} />
                  </div>
                  <div className="jTransition">
                    <div>
                      <b>{gate.condition}</b>
                      <button onClick={() => nav.work(key, item.id)}>
                        {item.no} {item.name}
                      </button>
                    </div>
                    <p>{gate.meaning}</p>
                    {gate.id === dispatch && (
                      <button className="jLink" onClick={() => nav.record('requested')}>
                        <History size={15} />
                        실행 예시에서 인계 추적
                        <ChevronRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}
const tabs = [
  ['home', '업무 관계', Network],
  ['bytopic', '업무 대상', ScanLine],
  ['outline', '단계와 작업', Layers],
  ['handoff', '인계 경로', Route],
]
export function GraphTabs({ mode, proc, option = '', subject = '' }) {
  const nav = useK()
  function switchTab(key) {
    if (key === 'home') nav.home(proc.id)
    if (key === 'bytopic') nav.byTopic(subject || rolesOf(proc)[0].id, proc.id)
    if (key === 'outline') nav.outline(proc.id, mode === 'outline' ? option : undefined)
    if (key === 'handoff') nav.handoff('all', proc.id)
  }
  return (
    <nav className="jTabs rTabs" aria-label="지도 보기 방식">
      {tabs.map(([key, name, Mark]) => (
        <button key={key} aria-current={mode === key ? 'page' : undefined} onClick={() => switchTab(key)}>
          <Mark size={17} />
          {name}
        </button>
      ))}
    </nav>
  )
}
function Tabs({ track, pid, onHome }) {
  const nav = useK()
  if (track) return <GraphTabs mode="handoff" proc={k.procs[pid]} />
  return (
    <nav className="jTabs" aria-label="지도 보기 방식">
      <button onClick={() => nav.home(pid)}>
        <Network size={17} />
        업무 관계
      </button>
      {!track && (
        <button aria-current="page" onClick={onHome}>
          <Map size={17} />
          분류 트리
        </button>
      )}
      <button aria-current={track ? 'page' : undefined} onClick={() => nav.handoff('all', pid)}>
        <Route size={17} />
        인계 경로
      </button>
      <button onClick={() => nav.atlas()}>
        <Boxes size={17} />
        시스템별
      </button>
    </nav>
  )
}

export default function Journey({
  menu,
  track,
  pid,
  edge,
  pick,
  draft,
  setDraft,
  pins,
  togglePin,
  full,
  setFull,
  mapState,
}) {
  const nav = useK()
  const [ref, { w, h }] = useBox()
  const [filters, update] = useState(mapState.current)
  const [overlay, display] = useState(false)
  const [mobileFilter, showFilter] = useState(false)
  const { query = '', subject = '', system = '', saved = false, purpose = '', list = false } = filters
  function apply(change) {
    mapState.current = { ...filters, page: 0, ...change }
    update(mapState.current)
  }
  function reset() {
    mapState.current = {}
    update({})
  }
  const rows = useMemo(() => browse(k, filters, pins), [filters, pins])
  const page = list ? Math.min(Math.max(0, Math.ceil(rows.length / pageLength) - 1), filters.page || 0) : 0
  const visible = list ? rows.slice(page * pageLength, (page + 1) * pageLength) : rows
  const hit = visible.find((r) => r.proc.id === pid) || visible[0]
  const proc = track ? k.procs[pid] : hit?.proc
  const input = useSearch()
  const aside = w >= 1010
  const amount = w < 681 ? 2 : Math.max(4, Math.min(7, Math.floor((h - 302) / 77)))
  const activeTrack = routeViews.find((t) => t.id === track)
  const choose = (id) => {
    pick(id)
    if (!aside) display(true)
  }
  const showAll = (id) => apply({ list: !!id, purpose: id === 'all' ? '' : id })
  const filtered = !!(query || system || subject || saved || purpose)
  const toMap = () => {
    reset()
    if (track) nav.home(pid)
  }
  useEffect(() => {
    if (aside || track) display(false)
  }, [aside, track])
  useEffect(() => {
    if (!proc) display(false)
  }, [proc])
  const details = proc && (
    <Preview
      key={proc.id + (hit?.hit?.id || '') + track}
      proc={proc}
      hit={!track ? hit?.hit : undefined}
      {...{ pins, togglePin, track }}
    />
  )
  return (
    <div className={'view jView jMap ' + (track ? 'rHandoff' : 'rTree')} ref={ref}>
      <MapHeader {...{menu,full,setFull}} />
<div className="jBody">
        <div className="jScene">
          {!activeTrack ? (
            <>
              <div className={'jControls ' + (mobileFilter ? 'reveal' : '')}>
                <SearchBox
                  inputRef={input}
                  placeholder="절차, 단계, 작업, API 검색"
                  value={query}
                  set={(query) => apply({ query })}
                  shortcut="/"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && visible[0])
                      choose(visible[0].proc.id)
                  }}
                />
                <Icon
                  className="jFilterToggle"
                  label="검색 필터"
                  active={mobileFilter || !!(subject || system || saved)}
                  aria-expanded={mobileFilter}
                  onClick={() => showFilter((v) => !v)}
                >
                  <SlidersHorizontal size={17} />
                </Icon>
                <div className="jFilters">
                  <Pick
                    label="업무 대상"
                    empty="모든 대상"
                    items={Object.values(topics)}
                    chosen={subject}
                    onChange={(subject) => apply({ subject })}
                  />
                  <Pick
                    label="시스템"
                    empty="모든 시스템"
                    items={lenses.system.groups}
                    chosen={system}
                    onChange={(system) => apply({ system })}
                  />
                  <Icon
                    className="jSwitch"
                    label="즐겨찾기만 보기"
                    active={saved}
                    aria-pressed={saved}
                    onClick={() => apply({ saved: !saved })}
                  >
                    <Star size={17} fill={saved ? 'currentColor' : 'none'} />
                  </Icon>
                </div>
                <div className="push" />
                <Icon
                  className="jSwitch jListSwitch"
                  label={list ? '지도로 보기' : '목록으로 보기'}
                  active={list}
                  onClick={() => showAll(list ? '' : 'all')}
                >
                  {list ? <Map size={18} /> : <LayoutList size={18} />}
                </Icon>
              </div>
              {rows.length === 0 ? (
                <NoResult reset={reset} />
              ) : list ? (
                <AllRows
                  rows={rows}
                  {...{ purpose, choose, page }}
                  setPage={(page) => apply({ page })}
                  selected={proc.id}
                  change={showAll}
                />
              ) : (
                <>
                  <div className="jForest">
                    <div className="jGrove">
                      {groups.map((g) => (
                        <Tree
                          key={g.id}
                          purpose={g}
                          rows={rows.filter((r) => r.proc.category === g.id)}
                          selected={proc.id}
                          {...{ choose, amount, showAll }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="jMapFoot">
                    {!aside && !filtered && proc ? (
                      <>
                        <button className="jChosenProc" onClick={() => choose(proc.id)}>
                          <ProcIcon proc={proc} size={15} />
                          <b>{proc.name}</b>
                        </button>
                        <button className="jLink" onClick={() => nav.work(proc.id)}>
                          절차 열기
                        </button>
                      </>
                    ) : (
                      <>
                        <span aria-live="polite">
                          <Layers size={15} />
                          {filtered ? '검색 결과 ' + rows.length + '개' : '전체 절차 ' + rows.length + '개'}
                        </span>
                        {filtered ? (
                          <button className="jLink" onClick={reset}>
                            초기화
                          </button>
                        ) : (
                          <span className="jSoft">목적별 대표 절차</span>
                        )}
                        <button className="jLink" onClick={() => nav.handoff('all', proc.id)}>
                          <Route size={15} />
                          인계 경로 보기
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </>
          ) : activeTrack === allRoutes ? (
            <RouteGraph {...{ pid, edge, choose, pick }} />
          ) : (
            <PathView track={activeTrack} {...{ pid, choose }} />
          )}
        </div>
        {aside && details && (
          <aside className="jPane" aria-label="절차 미리보기" key={proc.id}>
            {details}
          </aside>
        )}
        {!aside && overlay && details && (
          <Modal className="jSlide" title="절차 미리보기" close={() => display(false)}>
            {details}
          </Modal>
        )}
      </div>
    </div>
  )
}

const routeMarks = {
  'transfer-shift': '승인 후 첫 교대',
  'shift-incident': '긴급 대응 필요',
  'incident-analysis': '원인 분석 필요',
  'anomaly-incident': '긴급 경보 판정',
  'work101-production': '공정 기준 적용',
  'production-quality': '검사 기준 이탈',
  'incident-shift': '복구 후 교대',
  'regular-analysis': '보전 이력 이상',
}
function routeDrawing(w, h) {
  const space = Math.max(94, Math.min(150, Math.round(0.145 * w)))
  const width = (w - space * 2) / 3
  const height = 74
  const pitch = (h - 46) / 4
  const points = {}
  overviewRows.forEach((row, y) =>
    row.forEach((key, x) => {
      if (key) points[key] = { x: x * (space + width), y: 46 + (y + 0.5) * pitch }
    }),
  )
  function path(g) {
    const a = points[g.from]
    const b = points[g.to]
    const vertical = a.x === b.x
    const reverse = b.x < a.x
    const twoWay = !!ruleFor(g.to, g.from)
    const offset = twoWay ? (reverse ? 17 : -17) : 0
    const start = reverse ? a.x : a.x + width
    const end = reverse ? b.x + width + 3 : b.x - 3
    const x = (start + end) / 2
    const y = a.y + offset
    if (vertical) {
      const center = a.x + width / 2
      return {
        d: 'M' + center + ' ' + (a.y + height / 2) + ' V' + (b.y - height / 2 - 3),
        x: center,
        y: (a.y + b.y) / 2,
        reverse,
        vertical,
      }
    }
    if (a.y !== b.y) {
      const target = b.x + Math.min(28, width * 0.16)
      const ty = b.y + height / 2 + 3
      return {
        d: 'M' + start + ' ' + a.y + ' H' + (target - 20) + ' q20 0 20 -20 V' + ty,
        x,
        y: a.y,
        reverse,
        vertical,
      }
    }
    return { d: 'M' + start + ' ' + y + ' H' + end, x, y, reverse, vertical }
  }
  return { width, height, space, points, path }
}
function ConditionalNetwork({ pid, active, choose, chooseEdge }) {
  const [frame, { w, h }] = useBox()
  const { width, height, space, points, path } = routeDrawing(w, h)
  return (
    <div className="jNetFrame" ref={frame}>
      {w >= 640 ? (
        <div className="jNet">
          <svg width="100%" height="100%" aria-hidden>
            <defs>
              {['#abbcd5', '#2b61dc'].map((color, i) => (
                <marker
                  key={i}
                  id={'arrow-j' + i}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M1 1 L9 5 L1 9"
                    stroke={color}
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </marker>
              ))}
            </defs>
            {rules.map((g) => (
              <path
                key={g.id}
                d={path(g).d}
                data-route={g.id}
                className={g === active ? 'isOn' : ''}
                fill="none"
                markerEnd={g === active ? 'url(#arrow-j1)' : 'url(#arrow-j0)'}
              />
            ))}
          </svg>
          {groups.map((p, i) => {
            const Mark = purposeIcons[p.id]
            return (
              <h3
                key={p.id}
                className={'jNetPurpose kp-' + p.id}
                style={{ left: (width + space) * i, width }}
              >
                <Mark size={19} />
                {p.name}
                <span>{overviewRows.filter((r) => r[i]).length}</span>
              </h3>
            )
          })}
          {allRoutes.steps.map((id) => {
            const p = k.procs[id]
            const pt = points[id]
            return (
              <button
                key={id}
                className={'jNetProc kp-' + p.category}
                data-pid={id}
                aria-pressed={id === pid}
                onClick={() => choose(id)}
                style={{ width, height, left: pt.x, top: pt.y - height / 2 }}
              >
                <ProcIcon proc={p} size={16} />
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.system} · {p.stages.length}단계
                  </small>
                </span>
              </button>
            )
          })}
          {rules.map((g) => {
            const { x, y, reverse, vertical } = path(g)
            const Arrow = vertical ? ArrowDown : reverse ? ArrowLeft : ArrowRight
            return (
              <button
                key={g.id}
                data-rule={g.id}
                aria-pressed={active === g}
                title={g.condition}
                aria-label={k.procs[g.from].name + '에서 ' + k.procs[g.to].name + ' · ' + g.condition}
                onClick={() => chooseEdge(g)}
                className={'jNetGate ' + (reverse ? 'reverse' : '')}
                style={{ left: x, top: y, width: Math.min(space - 24, 111) }}
              >
                <span>{routeMarks[g.id]}</span>
                {vertical && <Arrow size={13} />}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="jSimpleNet">
          {groups.map((group) => (
            <section key={group.id}>
              <Purpose id={group.id} />
              {rules
                .filter((g) => k.procs[g.from].category === group.id)
                .map((g) => (
                  <button
                    key={g.id}
                    data-rule={g.id}
                    aria-pressed={active === g}
                    onClick={() => chooseEdge(g)}
                  >
                    <span>
                      {k.procs[g.from].name}
                      <ArrowRight size={13} />
                      {k.procs[g.to].name}
                    </span>
                    <b>{g.condition}</b>
                    <ChevronRight size={15} />
                  </button>
                ))}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
function RouteGraph({ pid, edge, pick, choose }) {
  const nav = useK()
  const options = related(pid)
  const gate =
    options.find((g) => g.id === edge) ||
    options.find((g) => g.from === pid) ||
    options[0] ||
    ruleFor('shift', 'incident')
  const origin = k.procs[gate.from]
  const position = k.byProc[gate.from].find((p) => p.job.id === gate.job)
  return (
    <div className="jOverview">
      <div className="jPathHead">
        <Pick
          label="인계 경로 선택"
          items={routeViews}
          chosen="all"
          onChange={(id) => nav.handoff(id, routeViews.find((t) => t.id === id).steps[1])}
        />
        <span>
          절차 {allRoutes.steps.length}개 · 인계 조건 {rules.length}개
        </span>
        <div className="push" />
        <button className="jLink" onClick={() => nav.handoff(trackFor(gate.from, gate.to).id, gate.from)}>
          <Route size={16} />
          경로 따라가기
        </button>
      </div>
      <div className="jNetScroll">
        <ConditionalNetwork {...{ pid, choose }} active={gate} chooseEdge={(g) => pick(g.from, g.id)} />
      </div>
      <section className="jRouteInfo" aria-live="polite">
        <div>
          <span className="jRouteLabel">인계 조건</span>
          <h3>{gate.condition}</h3>
          {gate.id === dispatch && (
            <button className="jLink" onClick={() => nav.record('requested')}>
              <History size={14} /> 실행 예시
            </button>
          )}
        </div>
        <p>{gate.meaning}</p>
        <div className="jRoutePair">
          <button onClick={() => nav.work(gate.from, gate.job)}>
            {origin.name} · {position.job.no} {position.job.name}
          </button>
          <ArrowRight size={15} />
          <button onClick={() => nav.work(gate.to)}>{k.procs[gate.to].name}</button>
        </div>
      </section>
    </div>
  )
}
