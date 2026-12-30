import { useFree100 } from '../canvas100/useFree100.js'
import { Outline100, GSOP100 } from '../canvas100/Outline100.jsx'
import { FreePanel100 } from '../canvas100/Panels100.jsx'
import { FlaskConical } from 'lucide-react'
import { useDesign98 } from './useDesign98.js'
import { GraphPanel98 } from './GraphPanel98.jsx'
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
  const [cardMode, setCardMode] = useState(() => document.documentElement.dataset.layout101 !== 'sheet')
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
  // Do not cover the blank authoring form with secondary metadata when
  // crossing from a wide desktop to a narrow window.
  useLayoutEffect(() => {
    if (!p.steps.length && !trial && !props.autoShow) setPanel(!phone)
  }, [phone])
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
  function select(target, page = 'main', show = true, scroll = true, ruleIndex) {
    if (free?.check()) return
    if (free.pending && f.byJob[target]) {
      free.connect(free.pending, target)
      return
    }
    free?.dismiss()
    free?.unfold(target)
    if (wire && f.byJob[target]) {
      connect(wire, target)
      return
    }
    const api = f.byApi[target]
    guard(() => {
      design.close()
      arm(null)
      if (show) {
        focusMap(false)
        openPanel(true)
      }
      if (scroll) bump()
      if (popup?.kind !== 'read' || api || page !== 'main' || target === 'root') pop(null)
      choose(api?.job.id || (target === 'root' ? '' : target), api?.link || '', page, ruleIndex)
    })
  }
  function setWire(value) {
    if (!value || !locked) arm(value)
  }
  function connect(w, target) {
    arm(null)
    if (!w || trial) return
    if (design.enabled)
      return design.connect({ kind: 'edge', from: w.from, ids: [w.exit], to: w.to || '' }, target)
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
    else if (design.mode) design.close()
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
    if (free?.key(e)) {
      stop()
      return
    }
    if (e.key === 'Escape') {
      stop()
      dismissTopLayer()
      return
    }
    if (trial || locked) return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      stop()
      if (!props.blocked && !design.checkForm()) save()
      return
    }
    if (typing) return
    if (
      design.staged &&
      (e.key === 'F2' || ((e.metaKey || e.ctrlKey) && ['y', 'z'].includes(e.key.toLowerCase()))) &&
      design.checkForm()
    ) {
      stop()
      return
    }
    if (!design.mode && design.enabled && j && id === j.job.id && e.key === 'Delete') {
      stop()
      design.remove()
      return
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
      stop()
      redo()
      return
    }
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
        open: ({ key, connectionId }) => select(makeKey(key, connectionId), 'main', true),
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
  const design = useDesign98(ctx, boardRef)
  const free = useFree100(ctx, design, boardRef)
  const hasFreePanel = free.editable && !!free.panel && !design.mode && !popup
  const [reviewPicker, setReviewPicker] = useState(null)
  const context = {
    ...ctx,
    reviewPicker,
    setReviewPicker,
    cardMode,
    setCardMode,
    free,
    design,
    ...(design.enabled
      ? {
          addJob: (stageId, from) => (from ? free.more(from) : free.add(null, '', stageId)),
          addStage: () => free.startMulti(),
          remove: () => free.remove(),
          duplicate: () => free.duplicate(),
          shift: design.shift,
          move: design.relocate,
        }
      : {}),
  }
  return (
    <Flow.Provider value={context}>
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
        onClickCapture={(e) => {
          if (design.onPick99(e)) return
          if (!design.staged || e.target.closest('.act98')) return
          const hit = e.target.closest(
            '.toolbar79 button,.left79 button,.canvas79 button,.pane79 .see98,.pane79 .treeOpener94,.pane79 .help81,.canvas79 [role="button"]',
          )
          if (hit && design.checkForm()) {
            e.stopPropagation()
            e.preventDefault()
          }
        }}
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
          {((!narrow && rail) || (narrow && popup?.kind === 'tree')) && !wide && <Outline100 />}
          <MapEditor />
          <div
            className="sideSlot81"
            hidden={(!panel && (!popup || popup.kind === 'tree') && !props.readingView) || wide}
          >
            <div
              className="kept92"
              hidden={
                (!!popup && popup.kind !== 'tree') || !!design.mode || !!design.drag || hasFreePanel
              }
            >
              {children}
            </div>
            {hasFreePanel && <FreePanel100 />}
            {(!!design.mode || !!design.drag) && <GraphPanel98 />}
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
                    <>
                      {free.repairs.map((r) => (
                        <button
                          type="button"
                          className="repair100"
                          key={r.k + '-' + r.link + '-' + r.name}
                          onClick={() => free.repair(r)}
                        >
                          <Check size={16} />
                          <span>
                            <b>{r.title}</b>
                            <br />
                            결과가 없으면 처음 입력한 {r.match.label} 사용
                          </span>
                        </button>
                      ))}
                      {issues.map((x, i) => (
                        <button
                          key={i}
                          onClick={() => select(x.link ? makeKey(x.id, x.link) : x.id || 'root')}
                        >
                          <Pic icon={AlertTriangle} />
                          {x.message}
                        </button>
                      ))}
                    </>
                  ) : popup.kind === 'read' ? (
                    <GSOP100 />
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
                <span>
                  {j
                    ? j.no + ' ' + jobTitle(j.job)
                    : stage
                      ? stageTitle(stage)
                      : doc.title || '새 업무 절차'}
                </span>
                <small>{trial ? trial.summary : '선택한 항목'}</small>
              </button>
              {!trial && (
                <Btn icon={Plus} kind="outline" onClick={() => (j ? free.more(j.job.id) : free.add())}>
                  {j ? '다음 작업 추가' : '작업 추가'}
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
        label={supported ? '흐름 연습 · 모의 실행' : '시험 실행 한 번 확인'}
        tip={
          supported
            ? '외부 요청 없이 예시와 이전 결과로 흐름을 확인합니다. API를 호출하려면 카드의 입출력을 여세요.'
            : '값을 넣어 한 번 따라보고 결과에서 기준을 저장합니다.'
        }
        className="simulate80"
        kind="outline"
        disabled={locked || !p.steps.length || (!supported && blocked)}
        onClick={() => startScope('all', j?.job.id || p.steps[0].key)}
      >
        <span>{supported ? '흐름 연습' : '시험 실행'}</span>{' '}
        <span className="one96">{supported ? '모의 실행' : '한 번 확인'}</span>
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
      <b>업무 절차를 한 줄씩 작성하기</b>
      <p>
        아래 빈 행에 이름을 입력하고 Enter를 누르면 앞 작업과 연결됩니다. 여러 줄을 한 번에 붙여 넣어도
        됩니다. 연필이나 F2로 이름을 고치고, 왼쪽 손잡이를 끌어 순서 변경안을 확인하세요.
      </p>
      <b>순서와 조건을 선으로 정하기</b>
      <p>
        ‘다음 작업’에서 조건이나 번호를 누르면 도착지를 선택할 수 있어요. 오른쪽 점을 다른 행까지 끌어도
        됩니다. 여러 조건이 한 곳으로 가면 연결선은 하나로 표시합니다.
      </p>
      <b>분기와 합류</b>
      <p>
        ‘분기 추가’를 누르거나 ‘선 연결’로 두 번째 작업을 선택하세요. 담당자 판정이나 API 결과에 따라 한
        경로로 진행합니다. 여러 경로를 같은 작업에 연결하면 한 번만 수행합니다.
      </p>
      <b>필요한 작업만 단계로 묶기</b>
      <p>
        상단 ‘단계로 묶기’를 누르고 묶을 행을 고르세요. Shift를 누른 채 작업을 선택할 수도 있어요. 단계는
        접고 펴거나 풀 수 있어요. Ctrl + Z로 변경을 되돌릴 수 있습니다.
      </p>
      <b>연결한 순서로 확인하기</b>
      <p>
        ‘GSOP 읽기’에서 전체 또는 한 경로만 읽을 수 있어요. ‘경로 미리보기’에서 조건을 바꾸거나 ▶ 버튼으로
        필요한 범위만 시험하세요. 시뮬레이션은 실제 API를 호출하지 않습니다.
      </p>
    </div>
  )
}
