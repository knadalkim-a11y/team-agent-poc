import { useState, useMemo, useRef, useEffect, useLayoutEffect } from 'react'
import {
  PanelLeft,
  PanelLeftClose,
  ChevronsDownUp,
  ChevronsUpDown,
  Network,
  Play,
  History,
  Pencil,
  ListTree,
  Plus,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  UserRound,
  Braces,
  Workflow,
  GitBranch,
  Check,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Cable,
  X,
  RotateCcw,
} from 'lucide-react'
import { shiftRun } from './execution'
import { RelationCrumb, useK } from './Kits'
import { selectionFor, taskForProc } from './knowledge'
import { ProcedureForm } from './Registration'
import { flatten, apiOf, two } from './model'
import { Icon, SearchBox, StarButton, useBox } from './common'
import { InputModal, JobModal, SampleModal } from './Forms'
import { WireCanvas } from './Wire'
import { Details, Flow } from './Details'

function Outline({ proc, jobs, op, open, add, hide, small }) {
  const [expanded, expand] = useState(
    () => new Set([op.stage, ...proc.stages.slice(0, proc.stages.length > 8 ? 1 : 3).map((s) => s.id)]),
  )
  const [q, change] = useState('')
  const root = useRef(null)
  const query = q.trim().toLowerCase()
  const matches = (text) => text.toLowerCase().includes(query)
  const sections = proc.stages
    .map((s, i) => ({
      ...s,
      i,
      items: jobs.filter(
        (j) =>
          j.stage === s.id &&
          (!query || matches([s.name, j.name, j.no, apiOf(j)?.name, apiOf(j)?.path].join(' '))),
      ),
    }))
    .filter((s) => s.items.length)
  const all = expanded.size === proc.stages.length
  useEffect(() => {
    expand((v) => new Set([...v, op.stage]))
    change('')
  }, [op.id])
  useLayoutEffect(() => {
    const row = root.current?.querySelector('[aria-current="step"]')
    if (!query && row) row.scrollIntoView({ block: 'nearest' })
  }, [op.id, query, expanded.has(op.stage)])
  function toggle(id) {
    const next = new Set(expanded)
    if (expanded.has(id)) next.delete(id)
    else next.add(id)
    expand(next)
  }
  function visit(id) {
    change('')
    open(id)
  }
  return (
    <aside className="outlinePane" aria-label="단계 및 작업">
      <div className="outHead">
        <h3>단계 및 작업</h3>
        <small>{proc.stages.length}단계</small>
        <div className="push" />
        <Icon
          label={all ? '모두 접기' : '모두 펼치기'}
          onClick={() => expand(new Set(all ? [] : proc.stages.map((s) => s.id)))}
        >
          {all ? <ChevronsDownUp size={16} /> : <ChevronsUpDown size={16} />}
        </Icon>
        <Icon label="단계 목록 닫기" onClick={hide}>
          {small ? <X size={18} /> : <PanelLeftClose size={16} />}
        </Icon>
      </div>
      <SearchBox
        value={q}
        set={change}
        placeholder="단계, 작업, API 검색"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && sections.length)
            visit(sections[0].items[0].id)
        }}
      />
      <div className="outScroll" ref={root}>
        {!sections.length && <p className="emptyline">일치하는 작업이 없습니다.</p>}
        {sections.map((s) => {
          const shown = query || expanded.has(s.id)
          return (
            <div key={s.id} className={'outSection ' + (op.stage === s.id ? 'current' : '')}>
              <button
                className="outToggle"
                aria-expanded={!!shown}
                onClick={() => (query ? visit(s.items[0].id) : toggle(s.id))}
              >
                {shown ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <span>{two(s.i + 1)}</span>
                <b>{s.name}</b>
                <small>{s.items.length}</small>
              </button>
              {shown && (
                <div className="outList">
                  {s.items.map((j) => (
                    <button
                      key={j.id}
                      title={j.no + ' ' + j.name}
                      data-job={j.id}
                      className={'outJob ' + (op.id === j.id ? 'current' : '')}
                      aria-current={op.id === j.id ? 'step' : undefined}
                      onClick={() => visit(j.id)}
                    >
                      {j.api ? <Braces size={16} /> : <UserRound size={16} />}
                      <span>{j.name}</span>
                    </button>
                  ))}
                  {!query && (
                    <button className="addJob" onClick={() => add('job', s.items.at(-1))}>
                      <Plus size={15} />
                      작업 추가
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="outFoot">
        <button className="btn outline full" onClick={() => add('stage', op)}>
          <Plus size={16} />
          단계 추가
        </button>
      </div>
    </aside>
  )
}
function Manual({ op, change }) {
  return (
    <section className="manual">
      <div className="manualTitle">
        <span>
          <UserRound size={19} />
        </span>
        <h3>담당자 작업</h3>
        <button className="text" onClick={change}>
          <Pencil size={14} />
          수정
        </button>
      </div>
      <p>{op.description}</p>
      <div className="hintLine">담당자가 직접 수행하는 작업입니다. 호출할 API가 없습니다.</div>
    </section>
  )
}
function JobFooter({ jobs, index, open }) {
  const prev = jobs[index - 1],
    next = jobs[index + 1]
  return (
    <footer className="jobPager">
      {prev && (
        <button onClick={() => open(prev.id)} title="이전 작업">
          <ChevronLeft size={16} />
          <span>이전 작업</span>
          <b>{prev.name}</b>
        </button>
      )}
      <div className="push" />
      <small>
        {index + 1} / {jobs.length}
      </small>
      <div className="push" />
      {next && (
        <button onClick={() => open(next.id)} title="다음 작업">
          <b>{next.name}</b>
          <span>다음 작업</span>
          <ChevronRight size={16} />
        </button>
      )}
    </footer>
  )
}

export default function Editor({
  jobId,
  startInput,
  openRun,
  openImpact,
  original,
  draft,
  onDraft,
  routeJob,
  menu,
  back,
  onMap,
  notify,
  pins,
  togglePin,
  w,
  openCatalog,
}) {
  const nav = useK()
  const proc = draft || original
  const jobs = useMemo(() => flatten(proc), [proc])
  const op = jobs.find((j) => j.id === jobId) || jobs.find((j) => j.id === proc.entry) || jobs[0]
  const place = selectionFor(proc.id, op.id)
  const priors = (op.deps || []).map((id) => jobs.find((j) => j.id === id)).filter(Boolean)
  const [panel, togglePanel] = useState(null)
  const [flow, showFlow] = useState(false)
  const [tab, setTab] = useState(0)
  const [wire, setWire] = useState(false)
  const [large, grow] = useState(false)
  const [hot, setHot] = useState('')
  const [focusField, emphasize] = useState(startInput || '')
  const [dialog, show] = useState(null)
  const [main, box] = useBox()
  const scroller = useRef(null)
  const small = w < 1000 || (box.w > 0 && box.w < 945)
  const visible = !large && (panel == null ? !small : panel)
  const index = jobs.indexOf(op)
  const close = () => show(null)
  const gotoMap = (key) => {
    onMap(key)
    if (draft) notify('지도에는 게시한 버전의 연결이 표시됩니다.')
  }
  const add = (kind, target) => {
    if (small) togglePanel(false)
    show({ kind, target })
  }
  const bind = (key, initial) => show({ kind: 'input', key, initial })
  const open = (id, input) => {
    setTab(0)
    showFlow(false)
    setWire(false)
    setHot('')
    emphasize(input || '')
    if (small) togglePanel(false)
    routeJob(id)
    scroller.current?.scrollTo(0, 0)
  }
  const resetView = () => {
    setWire(false)
    grow(false)
    setHot('')
    emphasize('')
    setTab(0)
  }
  useEffect(() => {
    togglePanel(null)
  }, [small])
  useEffect(() => {
    if (!op.inputs?.[startInput]) return
    setTab(0)
    emphasize(startInput)
  }, [op.id, startInput])
  useEffect(() => {
    function key(e) {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (small && visible) togglePanel(false)
      else if (wire) setWire(false)
      else if (large) grow(false)
      else if (flow) showFlow(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function mutate(label, next, selected) {
    const before = draft,
      prior = op.id
    onDraft(next)
    close()
    if (selected) open(selected)
    notify(label, () => {
      onDraft(before)
      open(prior)
    })
  }
  function applyInput(data) {
    const next = structuredClone(proc)
    const j = next.stages.find((s) => s.id === op.stage).jobs.find((j) => j.id === op.id)
    j.inputs[dialog.key] = data
    mutate('입력 연결을 변경했습니다.', next)
    setWire(false)
    setTab(0)
    setHot('')
    emphasize(dialog.key)
  }
  function applyJob(fields, stageName) {
    const next = structuredClone(proc)
    const stage = next.stages.find((s) => s.id === dialog.target.stage)
    if (dialog.kind === 'edit') {
      Object.assign(
        stage.jobs.find((j) => j.id === op.id),
        fields,
      )
      mutate('작업을 수정했습니다.', next)
    } else {
      const id = 'new' + (jobs.length + 1)
      const job = { ...fields, id }
      if (dialog.kind === 'stage')
        next.stages.push({ id: 's' + next.stages.length, name: stageName, jobs: [job] })
      else stage.jobs.push(job)
      mutate(dialog.kind === 'stage' ? '단계를 추가했습니다.' : '작업을 추가했습니다.', next, id)
    }
  }
  const narrow = box.w - (visible && !small ? 252 : 0) < 804
  const activeField = hot || (!wire && focusField ? (tab === 0 ? 'i' : 'o') + focusField : '')
  const chooseOutput = (key) => {
    setTab(1)
    emphasize(key)
    if (large) grow(false)
  }
  return (
    <div
      className={
        'view editor ' +
        (small ? 'smallEditor ' : '') +
        (narrow ? 'slimEditor ' : '') +
        (large ? 'largeEditor' : '')
      }
    >
      <header className="bar editBar">
        <Icon label="사이드바 열기 및 접기" className="menuSwitch" onClick={menu}>
          <PanelLeft size={19} />
        </Icon>
        <span className="sep" />
        <Icon label="돌아가기" className="backButton" onClick={back}>
          <ArrowLeft size={18} />
        </Icon>
        <button className="crumbLink" onClick={openCatalog}>
          업무 절차
        </button>
        <ChevronRight className="crumbDivider" size={15} />
        <h1>{proc.name}</h1>
        <span className="vtag">v{proc.version}</span>
        {draft && (
          <button
            className="draftAction"
            title="게시본으로 초기화"
            aria-label="게시본으로 초기화"
            onClick={() => mutate('게시한 버전으로 돌아왔습니다.', undefined, original.entry)}
          >
            <span>수정 중</span>
            <RotateCcw size={14} />
          </button>
        )}
        <StarButton node={proc} pins={pins} togglePin={togglePin} />
        <div className="push" />
        <button
          className="btn outline toMap"
          aria-label="업무 지도에서 보기"
          onClick={() => {
            const active = place?.tid ? place : taskForProc(proc.id)
            nav.graph('purpose', active.tid, 'p-' + proc.id)
            if (draft) notify('지도에는 게시한 버전의 연결이 표시됩니다.')
          }}
        >
          <Network size={16} />
          <span>업무 지도</span>
        </button>
        {proc.id === 'shift' && shiftRun.byJob.has(op.id) && (
          <button
            className="btn outline historyEntry"
            title="게시한 버전의 실행 기록 예시"
            aria-label="실행 기록 예시"
            onClick={() => openRun(op.id)}
          >
            <History size={16} />
            <span>실행 기록 예시</span>
          </button>
        )}
        <button
          className="btn primary toSample"
          aria-label="실행 미리보기"
          onClick={() => show({ kind: 'sample' })}
        >
          <Play size={15} />
          <span>실행 미리보기</span>
        </button>
      </header>
      <div ref={main} className="authorBody">
        {small && visible && (
          <button className="outlineShade" aria-label="단계 목록 접기" onClick={() => togglePanel(false)} />
        )}
        {visible && <Outline {...{ proc, jobs, op, open, add, small }} hide={() => togglePanel(false)} />}
        <div className="editContent">
          <div className="editMode">
            {!visible && !large && (
              <button className="btn outline viewTree" onClick={() => togglePanel(true)}>
                <ListTree size={16} />
                <span>단계 및 작업</span>
              </button>
            )}
            {visible && !small && !large && (
              <div className="breadcrumbs">
                <span>{two(op.stageNo)}</span>
                <span>{op.stageName}</span>
                <ChevronRight size={14} />
                작업 {op.no}
              </div>
            )}
            <div className="push" />
            {!large && (
              <div className="segment">
                <button
                  className={flow ? '' : 'active'}
                  aria-pressed={!flow}
                  onClick={() => {
                    if (flow) {
                      resetView()
                      showFlow(false)
                    }
                  }}
                >
                  <GitBranch size={15} />
                  작업 연결
                </button>
                <button
                  className={flow ? 'active' : ''}
                  aria-pressed={flow}
                  onClick={() => {
                    resetView()
                    showFlow(true)
                  }}
                >
                  <Workflow size={15} />
                  전체 흐름
                </button>
              </div>
            )}
          </div>
          <div className="authorScroll" key={flow ? 'flow' : 'work'} ref={scroller}>
            {flow ? (
              <Flow {...{ proc, jobs, op, open }} />
            ) : (
              <div className="authorInner" key={op.id}>
                {!large && (
                  <>
                    <RelationCrumb
                      proc={proc}
                      job={op}
                      editable
                      onClick={() => show({ kind: 'procedure' })}
                    />
                    {draft && (
                      <p className="kDraftHint">
                        이 탭에서 수정 중입니다. 지도와 배치 비교는 게시본 기준입니다.
                      </p>
                    )}
                  </>
                )}
                <div className="jobHead">
                  <div>
                    <div className="jobTitle">
                      {(!visible || small) && <span>{op.no}</span>}
                      <h2>{op.name}</h2>
                      <Icon label="작업 수정" onClick={() => show({ kind: 'edit', target: op })}>
                        <Pencil size={15} />
                      </Icon>
                    </div>
                    {op.api && <p>{op.description}</p>}
                    {!large && !!priors.length && (
                      <div className="kPrior">
                        <span>선행 조건</span>
                        {priors.map((j) => (
                          <button key={j.id} onClick={() => open(j.id)}>
                            {j.no} {j.name} 완료
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {op.api && (
                    <div className="wireTools">
                      <button
                        className={'btn outline ' + (wire ? 'active' : '')}
                        aria-pressed={wire}
                        onClick={() => {
                          setHot('')
                          emphasize('')
                          setWire(!wire)
                        }}
                      >
                        {wire ? <Check size={16} /> : <Cable size={16} />}
                        {wire ? '편집 완료' : '연결 편집'}
                      </button>
                      <Icon
                        label={large ? '기본 크기로' : '연결 크게 보기'}
                        className="outline"
                        onClick={() => grow(!large)}
                      >
                        {large ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                      </Icon>
                    </div>
                  )}
                </div>
                {op.api ? (
                  <>
                    <WireCanvas
                      {...{ jobs, op, setHot, chooseOutput, open, bind, wire, notify }}
                      hot={activeField}
                      onMap={gotoMap}
                    />
                    {!large && (
                      <Details
                        {...{ jobs, op, setHot, tab, bind, open, focusField }}
                        openImpact={!draft ? (field) => openImpact(field, proc.id) : null}
                        hot={activeField}
                        setTab={(n) => {
                          setTab(n)
                          emphasize('')
                          setHot('')
                        }}
                        onMap={gotoMap}
                      />
                    )}
                  </>
                ) : (
                  <Manual op={op} change={() => show({ kind: 'edit', target: op })} />
                )}
              </div>
            )}
          </div>
          {!flow && <JobFooter {...{ jobs, index, open }} />}
        </div>
      </div>
      {dialog?.kind === 'input' && (
        <InputModal
          op={op}
          jobs={jobs}
          target={dialog.key}
          initial={dialog.initial}
          close={close}
          apply={applyInput}
        />
      )}
      {dialog?.kind === 'procedure' && (
        <ProcedureForm
          proc={proc}
          close={close}
          save={(next) => mutate('절차 정보를 수정했습니다.', next)}
        />
      )}
      {dialog?.kind === 'sample' && <SampleModal {...{ op, jobs, proc, close, openRun }} />}
      {['edit', 'job', 'stage'].includes(dialog?.kind) && (
        <JobModal op={dialog.target} kind={dialog.kind} close={close} apply={applyJob} />
      )}
    </div>
  )
}
