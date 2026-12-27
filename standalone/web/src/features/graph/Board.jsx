import { FlaskConical } from 'lucide-react'
import { rememberFocus } from '../../shared/activity.js'
import { describeTransfer } from '../../domain/dataflow/describe.js'
import { recallPosition } from '../../shared/continuity.js'
import { InlineStatus } from '../../shared/InlineStatus.jsx'
import { useState, useLayoutEffect, useEffect, useMemo, useRef } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  BookOpen,
  Undo2,
  Redo2,
  AlertTriangle,
  Plus,
  Save,
  Play,
  Check,
  PenLine,
  Info,
  Braces,
  History,
} from 'lucide-react'
import { useMedia } from '../../shared/WorkspaceUI.jsx'

import { Btn, Pic, cx } from '../../shared/GraphControls.jsx'
import { Flow, useFlow } from '../../shared/FlowContext.jsx'
import { Outline, MapEditor } from './Canvas.jsx'
import { graph, attachRoute, duplicateNode, jobTitle, stageTitle } from '../../domain/graph/editor.js'
import { categories } from '../../domain/graph/model.js'
import { makeKey } from '../../domain/connections/plan.js'
import './editor.css'

export default function Board(props) {
  const {
    p,
    def,
    selected,
    linkId,
    choose,
    guard,
    change,
    request,
    issues,
    addJob,
    addStage,
    relocate,
    trial,
    live,
    locked,
    undo,
    redo,
    save,
    children,
  } = props
  const f = useMemo(() => graph(p), [p])
  const key = linkId ? makeKey(selected, linkId) : ''
  const id = f.byApi[key] ? key : selected || 'root'
  const activeApi = f.byApi[id]
  const j = f.byJob[activeApi?.job.id || id],
    stage = j?.stage || f.byStage[id]?.stage
  useLayoutEffect(() => {
    if (!trial && j) rememberFocus(props.memoryKey, j.job.id)
  }, [j?.job.id, props.memoryKey, !!trial])
  const doc = useMemo(
    () => ({
      stages: f.stages.map((s) => s.stage),
      title: def.name,
      category: categories[def.category],
      system: def.system_id,
    }),
    [f, def],
  )
  const phone = useMedia('(max-width: 760px)'),
    narrow = useMedia('(max-width: 959px)')
  const [rail, openRail] = useState(true),
    [panel, setPanel] = useState(() => !phone || props.autoShow || !!trial)
  const [tall, full] = useState(false),
    [zoom, setZoom] = useState(() => recallPosition(props.memoryKey)?.zoom || 1),
    [wide, focusMap] = useState(false)
  const [fold, setFold] = useState(() => new Set())
  const [jump, to] = useState(0),
    [rename, writing] = useState(null),
    [popup, pop] = useState(null),
    [wire, arm] = useState(null)
  const boardRef = useRef(null)
  const treeOpen = narrow && popup?.kind === 'tree'
  const lastTree = useRef(false)
  // On small screens the tree replaces the canvas. Leaving focus on that
  // now-hidden opener would dispatch Escape to the outer document instead.
  useLayoutEffect(() => {
    const root = boardRef.current
    if (!root) return
    if (treeOpen) {
      const current = root.querySelector(
        '.left79 button[data-tree="true"],.left79 [data-tree="true"] button',
      )
      const item = current || root.querySelector('.left79 button')
      item?.focus({ preventScroll: true })
    } else if (lastTree.current && document.activeElement === document.body) {
      const trigger = root.querySelector('.pane79 .treeOpener94')
      trigger?.focus({ preventScroll: true })
    }
    lastTree.current = treeOpen
  }, [treeOpen])
  useLayoutEffect(() => {
    const el = boardRef.current
    if (!el) return
    const nodes = Array.from(
      el.querySelectorAll(':scope > .toolbar79, :scope > .body79 > .board79, :scope > .body79 > .left79'),
    )
    nodes.forEach((item) => (item.inert = !!props.readingView))
    return () => nodes.forEach((item) => (item.inert = false))
  }, [props.readingView, wide, rail])
  const prev = useRef(id)
  const bump = () => to((n) => n + 1)
  function openPanel(next) {
    if (!next && locked && !live) return props.warnLocked?.()
    setPanel(next)
    full(false)
  }
  useLayoutEffect(() => {
    if (stage && fold.has(stage.id))
      setFold((v) => {
        if (!v.has(stage.id)) return v
        const c = new Set(v)
        c.delete(stage.id)
        return c
      })
    if (prev.current !== id) {
      prev.current = id
      if ((!phone || trial) && !panel) setPanel(true)
    }
  }, [id, stage?.id])
  useLayoutEffect(() => {
    if (props.signal) {
      setPanel(true)
      focusMap(false)
      pop(null)
      bump()
    }
  }, [props.signal])
  useEffect(() => {
    arm(null)
  }, [p, trial?.status])
  useEffect(() => {
    if (!narrow && popup?.kind === 'tree') pop(null)
  }, [narrow])
  function select(target, page = 'main', show = true, scroll = true) {
    if (wire && f.byJob[target]) {
      connect(wire, target)
      return
    }
    const api = f.byApi[target]
    guard(() => {
      arm(null)
      if (show) {
        focusMap(false)
        openPanel(true)
      }
      if (scroll) bump()
      if (popup?.kind !== 'read' || api || page !== 'main' || target === 'root') pop(null)
      choose(api?.job.id || (target === 'root' ? '' : target), api?.link || '', page)
    })
  }
  function setWire(value) {
    if (!value || !locked) arm(value)
  }
  function connect(w, target) {
    arm(null)
    if (!w || trial) return
    guard(() => {
      const from = f.byJob[w.from],
        next = f.byJob[target]
      if (!from || (target && (!next || next.m <= from.m))) {
        request.setError('같은 작업이나 이전 작업으로는 연결할 수 없습니다. 뒤의 작업을 선택하세요.')
        return
      }
      if (w.to === target) {
        request.setNotice('이미 연결된 경로입니다.')
        return
      }
      change((d) => attachRoute(d, p, w.from, w.exit, target))
      choose(w.from, '', 'route')
      request.setNotice(
        from.no +
          ' ' +
          w.label +
          ' → ' +
          (next ? next.no + ' ' + jobTitle(next.job) : '여기서 종료') +
          ' · 연결했습니다.',
      )
    })
  }
  function duplicate() {
    if (!id || !def.nodes[id]) return
    if (Object.keys(def.nodes).length + def.nodes[id].children.length >= 250) {
      request.setError('단계와 작업은 합쳐서 249개까지 등록할 수 있습니다.')
      return
    }
    guard(() => change((d) => duplicateNode(d, id), true))
  }
  const editName = (key, value) =>
    change(
      (d) => {
        d.nodes[key].name = value
      },
      false,
      'title' + key,
    )
  function nameHere(key) {
    if (trial || locked || wire) return
    writing({ key, before: def.nodes[key].name })
  }
  function dismissTopLayer() {
    if (wire) arm(null)
    else if (wide) focusMap(false)
    else if (popup) pop(null)
    else if (props.escape?.()) return
    else if (phone) openPanel(false)
  }
  function onKey(e) {
    if (props.readingView || e.defaultPrevented || e.nativeEvent.isComposing) return
    const typing = e.target.matches('input,textarea,select,[contenteditable=true]')
    const stop = () => {
      e.preventDefault()
      e.stopPropagation()
    }
    if (e.key === 'Escape') {
      stop()
      dismissTopLayer()
      return
    }
    if (trial || locked) return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      stop()
      if (!props.blocked) save()
    }
    if (typing) return
    if (e.key === 'F2' && id !== 'root' && def.nodes[id]) {
      stop()
      nameHere(id)
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      stop()
      if (e.shiftKey) redo()
      else undo()
    }
  }
  const trialDisplay = useMemo(
    () =>
      trial && Object.keys(trial.answers || {}).length
        ? {
            trial: true,
            unit: { kind: trial.onlyApi ? 'api' : 'selection', keys: [...(trial.scope || [])] },
          }
        : null,
    [trial],
  )
  const callRows = useMemo(() => {
    const calls = []
    if (trial && !live)
      for (const a of f.apis) {
        const current = trial.answers?.[a.id]
        if (!current?.evidence) continue
        calls.push({
          ...current.evidence,
          key: a.job.id,
          operation_id: a.call.l.operation_id,
          version: a.call.l.version,
          status: current.failed ? 'failed' : 'succeeded',
          count: current.rows.length,
        })
      }
    return describeTransfer(p, calls, trialDisplay)
  }, [p, f, trial, live, trialDisplay])
  const editorPreview = live
    ? null
    : {
        trialActive: trial,
        display: trialDisplay,
        editingDraft: true,
        p,
        busy: trial ? false : locked,
        canTest: props.supported,
        marks: new Map(),
        calls: callRows.flatMap((c) => (c.open && c.actual ? [c.actual] : [])),
        ioCalls: callRows,
        io: activeApi ? { job: activeApi.job.id, id: activeApi.id } : null,
        ioJob: activeApi?.job.id,
        apiProblem: (key) => issues.some((x) => x.id === key),
        previewResult: (key) => !trial && props.model?.results.get(key),
        inspectData: (e, focus) => select(focus?.id || focus.job),
        inspectLink: (e, from, to, link) => select(makeKey(to, link.receiverId)),
        open: ({ key, connectionId }) => props.startScope('api', key, '', connectionId),
      }
  const ctx = {
    editorPreview,
    ...props,
    f,
    doc,
    stage,
    j,
    activeApi,
    id,
    select,
    wire,
    setWire,
    connect,
    duplicate,
    nameHere,
    editName,
    writing,
    rename,
    phone,
    narrow,
    rail,
    openRail,
    panel,
    openPanel,
    tall,
    full,
    wide,
    focusMap,
    zoom,
    setZoom,
    fold,
    setFold,
    // A new selection is itself a scroll request. No second render just to bump a counter.
    jump: JSON.stringify([jump, id]),
    to,
    pop,
    popup,
    move: (key, sid, before) => relocate('job', key, before, sid),
  }
  return (
    <Flow.Provider value={ctx}>
      <div
        className={cx(
          'desk79 edit80 flow81',
          phone && (panel || (popup && popup.kind !== 'tree') || props.readingView) && !wide && 'peek79',
          tall && 'tall79',
          wide && 'focus79',
          trial && 'sim80',
          props.checkingCriterion && 'comparing95',
          live && 'runtime81',
          props.readingView && 'reading83',
        )}
        ref={boardRef}
        onKeyDown={onKey}
        onBlur={(e) => {
          if (e.target.matches('input,textarea')) props.endGroup?.()
        }}
      >
        {!wide && (props.toolbar || <Actions />)}
        {props.feedback}
        {props.fromHistoryView && !trial && !props.readingView && (
          <div className="improve83" role="status">
            <Info size={15} />
            <span>
              실행 기록에서 열었습니다. {props.fromHistoryView} · 수정 후 시험하고 새 판으로 게시하세요.
            </span>
          </div>
        )}
        <div
          className="body79"
          role="region"
          aria-label={live ? '업무 진행' : trial ? '초안 시험' : '절차 편집'}
        >
          {((!narrow && rail) || (narrow && popup?.kind === 'tree')) && !wide && <Outline />}
          <MapEditor />
          <div
            className="sideSlot81"
            hidden={(!panel && (!popup || popup.kind === 'tree') && !props.readingView) || wide}
          >
            <div className="kept92" hidden={!!popup && popup.kind !== 'tree'}>
              {children}
            </div>
            {popup && popup.kind !== 'tree' && (
              <InlineStatus
                title={
                  {
                    read: 'GSOP 읽기',
                    issues: '확인할 연결과 입력',
                    tree: '절차 구성',
                    help: '작업 흐름 사용 안내',
                  }[popup.kind]
                }
                close={() => pop(null)}
              >
                <div className="pop81">
                  {popup.kind === 'issues' ? (
                    issues.map((x, i) => (
                      <button
                        key={i}
                        onClick={() => select(x.link ? makeKey(x.id, x.link) : x.id || 'root')}
                      >
                        <Pic icon={AlertTriangle} />
                        {x.message}
                      </button>
                    ))
                  ) : popup.kind === 'read' ? (
                    <Paper />
                  ) : (
                    <Help />
                  )}
                </div>
              </InlineStatus>
            )}
          </div>
          {phone && !panel && !wide && !popup && !props.readingView && (
            <div className="quick79 compact80">
              <button onClick={() => openPanel(true)}>
                <span>{j ? j.no + ' ' + jobTitle(j.job) : stage ? stageTitle(stage) : doc.title}</span>
                <small>{trial ? trial.summary : '선택한 항목'}</small>
              </button>
              {!trial && (
                <Btn
                  icon={Plus}
                  kind="outline"
                  onClick={() => (stage ? addJob(stage.id, j?.job.id) : addStage())}
                >
                  {stage ? '작업 추가' : '단계 추가'}
                </Btn>
              )}
              <Btn kind="primary" onClick={() => openPanel(true)}>
                {live
                  ? '작업 열기'
                  : props.checkingCriterion
                    ? '비교 결과'
                    : trial
                      ? '시험 보기'
                      : '설정'}
              </Btn>
            </div>
          )}
        </div>
      </div>
    </Flow.Provider>
  )
}
function EditingTools() {
  const {
    openRegistrationPanel,
    openTrialHistory,
    popup,
    pop,
    locked,
    past,
    future,
    undo,
    redo,
    issues,
    p,
    supported,
    blocked,
    startScope,
    j,
    criterionCount,
    saved,
    dirty,
    save,
    review,
  } = useFlow()
  return (
    <>
      {openRegistrationPanel && (
        <Btn icon={Braces} className="utility92" label="API 등록" onClick={openRegistrationPanel} />
      )}
      {openTrialHistory && (
        <Btn icon={History} className="utility92" label="시험 기록" onClick={openTrialHistory} />
      )}
      <Btn
        icon={BookOpen}
        className="read80"
        label="GSOP 읽기"
        aria-expanded={popup?.kind === 'read'}
        onClick={() => pop(popup?.kind === 'read' ? null : { kind: 'read' })}
      >
        <span>GSOP 읽기</span>
      </Btn>
      <div className="hist80">
        <Btn icon={Undo2} label="실행 취소" disabled={locked || !past.length} onClick={undo} />
        <Btn icon={Redo2} label="다시 실행" disabled={locked || !future.length} onClick={redo} />
      </div>
      {issues.length > 0 && (
        <Btn
          icon={AlertTriangle}
          className="problems80"
          label={'확인 ' + issues.length}
          onClick={() => pop({ kind: 'issues' })}
        >
          <span>확인 </span>
          {issues.length}
        </Btn>
      )}
      <Btn
        icon={Play}
        label="시험 실행 한 번 확인"
        tip="값을 넣어 한 번 따라보고 결과에서 기준을 저장합니다."
        className="simulate80"
        kind="outline"
        disabled={locked || !p.steps.length || (!supported && blocked)}
        onClick={() => startScope('all', j?.job.id || p.steps[0].key)}
      >
        <span>시험 실행</span> <span className="one96">한 번 확인</span>
      </Btn>
      {supported && p.steps.length > 0 && (
        <Btn
          icon={FlaskConical}
          className="openSim95"
          size={15}
          label={'시뮬레이션 ' + (criterionCount ? '기준 ' + criterionCount + '개 비교' : '기준 비교')}
          tip="저장한 기준으로 수정 전후의 경로와 전달값을 비교합니다."
          disabled={locked}
          onClick={() => startScope('check95', p.steps[0].key)}
        >
          시뮬레이션{' '}
          <span className="hint96">
            {criterionCount ? '기준 ' + criterionCount + '개 비교' : '기준 비교'}
          </span>
        </Btn>
      )}
      <Btn
        icon={Save}
        kind="primary"
        label="초안 저장"
        className="save80"
        disabled={blocked || (!!saved && !dirty)}
        onClick={save}
      >
        <span>초안 저장</span>
      </Btn>
      <Btn
        icon={Check}
        kind="outline"
        label="게시 검토"
        className="publish81"
        disabled={blocked}
        onClick={review}
      >
        <span>게시 검토</span>
      </Btn>
    </>
  )
}
function Actions() {
  const { doc, select, back, dirty, saved, trial, closeTrial, checkingCriterion } = useFlow()
  return (
    <div className={cx('toolbar79 action80', !trial && 'editing96')}>
      {!trial && (
        <>
          <Btn className="back80" icon={ChevronLeft} label="업무 절차로" onClick={back}>
            <span>업무 절차로</span>
          </Btn>
          <span className="divider79" />
        </>
      )}
      <div className="pills79">
        <span>{doc.system}</span>
        <span>{doc.category}</span>
      </div>
      <h1>
        <button title="절차 정보 편집" onClick={() => (trial ? null : select('root'))} disabled={!!trial}>
          <span>{doc.title || '새 업무 절차'}</span>
          {!trial && <Pic icon={PenLine} size={14} />}
        </button>
      </h1>
      {trial ? (
        <span className="saveState80">{checkingCriterion ? '시뮬레이션' : '초안 시험'}</span>
      ) : (
        <span className={cx('saveState80', dirty && 'dirty80')}>
          {dirty ? '저장 전' : saved ? '초안' : '새 절차'}
        </span>
      )}
      <span className="end79" />
      <div className="tools79">
        {trial ? (
          <Btn
            icon={ArrowLeft}
            kind="outline"
            label={
              checkingCriterion ? '시뮬레이션 닫고 편집으로 돌아가기' : '시험 닫고 편집으로 돌아가기'
            }
            onClick={closeTrial}
          >
            <span>편집으로 돌아가기</span>
          </Btn>
        ) : (
          <EditingTools />
        )}
      </div>
    </div>
  )
}
function Help() {
  return (
    <div className="notes81">
      <b>순서를 적으면 기본 흐름이 만들어집니다.</b>
      <p>두 번 클릭하거나 F2로 이름을 고치세요. + 버튼으로 사이에 작업을 추가할 수 있습니다.</p>
      <b>다음 작업을 연결하세요.</b>
      <p>
        보라색 연결점을 뒤의 작업으로 끌거나, 연결점을 누른 뒤 작업을 선택하세요. 여러 경로를 같은 작업에
        연결하면 선택된 경로에서 한 번 이어집니다. Esc를 누르면 연결이 취소됩니다.
      </p>
      <b>실행 순서와 전달하는 값은 별개입니다.</b>
      <p>파란색 항목을 눌러 이전 API의 어떤 결과가 다음 작업에 쓰이는지 확인하세요.</p>
      <b>원하는 범위만 시험하세요.</b>
      <p>
        단계, 작업, API의 ▶ 버튼으로 시험 범위를 선택합니다. 모의 시험은 예시 응답을 쓰고, 시험 조회는
        연결된 API를 호출합니다.
      </p>
    </div>
  )
}
function Paper() {
  const { f, doc, select, j } = useFlow()
  const point = useRef(null)
  useLayoutEffect(() => {
    point.current?.scrollIntoView({ block: 'nearest' })
  }, [j?.job.id])
  return (
    <div className="paper81 paper92">
      <h2>{doc.title}</h2>
      {f.stages.map(({ stage: s, no }) => (
        <section key={s.id}>
          <h3>
            {no}단계 · {stageTitle(s)}
          </h3>
          {s.jobs.map((z) => (
            <div
              key={z.id}
              className={j?.job.id === z.id ? 'reading92' : ''}
              ref={j?.job.id === z.id ? point : null}
            >
              <button aria-current={j?.job.id === z.id ? 'step' : undefined} onClick={() => select(z.id)}>
                {f.byJob[z.id].no} {jobTitle(z)}
              </button>
              <p>{z.step.node.instructions}</p>
              {z.apis.map((a) => (
                <p key={a.id}>
                  API · {a.title}{' '}
                  {Object.values(a.inputs)
                    .map((v) => v.column)
                    .join(' · ')}
                </p>
              ))}
              {z.confirm && <p>담당자 확인 · {z.step.node.completion?.rule || '직접 확인 후 완료'}</p>}
              {z.exits.map((e) => (
                <small key={e.id}>
                  {e.text} →{' '}
                  {e.to
                    ? f.byJob[e.to]?.no + ' ' + (f.byJob[e.to]?.job.title || '연결 확인')
                    : '여기서 종료'}{' '}
                </small>
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
