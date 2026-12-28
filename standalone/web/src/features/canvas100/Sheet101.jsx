import { useState, useRef, useLayoutEffect, useEffect, useMemo } from 'react'
import { ReactFlow, ConnectionLineType } from '@xyflow/react'
import {
  ArrowDown,
  ArrowUp,
  ArrowRight,
  CornerDownLeft,
  Check,
  GitBranch,
  GitMerge,
  Group,
  GripVertical,
  Link2,
  Plus,
  ListPlus,
  Layers,
  Play,
  Trash2,
  Move,
  FileText,
  X,
  SquareDashedMousePointer,
  Rows3,
  MoveVertical,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  CheckSquare,
  Square,
  TableProperties,
  Network,
  MousePointerClick,
  TriangleAlert,
  ClipboardList,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { layout101, appendRows101, moveRows101 } from '../../domain/graph/sheet101.js'
import { graphReachable } from '../../domain/graph/routing.js'
import { nodes101, edges101, action101 } from './SheetRows101.jsx'
import { GuideFooter } from '../graph/Details.jsx'
import { workSize100 } from '../../domain/graph/free100.js'

const fmtName = (e) => e.no + ' ' + e.job.title
function feedback101(a, error) {
  a?.notice(error?.message || String(error || '다시 확인해 주세요.'))
}
export function Insert101({ box, mode = 'sheet' }) {
  const inline = mode !== 'sheet'
  const rail = mode === 'rail'
  const ctx = useFlow()
  const { free: a, def, f, onList100, change, phone, request, trial } = ctx
  const [title, type] = useState(''),
    [stage, setStage] = useState(''),
    [creating, create] = useState(false)
  const [error, warn] = useState('')
  const [batch, many] = useState(null)
  const last = f.jobs.at(-1)
  const proposal = useRef(),
    task = useRef(),
    stageName = useRef()
  const focusNext = () =>
    requestAnimationFrame(() => {
      const input =
        task.current ||
        (inline &&
          document.querySelector('.railEntry102 .addRow101 input, .barEntry102 .addRow101 input'))
      if (input) {
        input.focus({ preventScroll: true })
        input.scrollIntoView({ block: 'nearest' })
      }
    })
  const [reference, base] = useState('')
  const ends = f.jobs.filter((x) => x.job.route.mode === 'end')
  const tail = ends.find((x) => x.job.id === reference) || ends.at(-1) || last
  function add(e) {
    e?.preventDefault()
    if (!a?.editable || a.check()) return
    if (creating && !stage.trim()) {
      warn('단계 이름을 입력하세요.')
      stageName.current?.focus()
      return
    }
    const names = batch || [title.trim()]
    if (!names[0]) {
      warn('추가할 작업의 이름을 입력하세요.')
      return task.current?.focus()
    }
    if (tail && tail.job.route.mode === 'branch') {
      warn('마지막 작업의 경로 중 추가할 위치를 선택하세요.')
      a.more(tail.job.id)
      return
    }
    let addedKey = ''
    const ok = a.commit(
      (d) => {
        addedKey = appendRows101(d, names, { from: tail?.job.id || '', stage: creating ? stage : '' })
        return addedKey
      },
      '',
      !tail
        ? names.length > 1
          ? '입력한 순서로 연결했어요.'
          : '첫 작업에서 시작합니다.'
        : names.length + '개 작업을 연결했어요.',
    )
    if (ok) {
      type('')
      setStage('')
      create(false)
      base(addedKey)
      if (inline && phone) ctx.openPanel(false)
      warn('')
      many(null)
      focusNext()
    }
    return ok
  }
  const opening = !last
  if (!a?.editable) return null
  const name = def.name || ''
  const defaultName = /^(?:새 업무 절차|새 절차|제목 없음|업무 절차)$/.test(name)
  const parent = ends
  const chooseEnd = parent.length > 1
  return (
    <div className={'insert101 ' + (opening ? 'onboard101' : '')} ref={proposal}>
      {rail && (
        <div className="continue102">
          <b>이어서 작성</b>
          <span>Enter로 연결</span>
        </div>
      )}
      {opening && (
        <>
          <div className="starterLabel101">
            <ClipboardList size={21} />
            <h3>업무 절차를 작성하세요</h3>
          </div>
          <p>
            {inline
              ? '작업을 입력하고 Enter를 누르면 카드가 순서대로 연결돼요. 여러 줄을 한 번에 붙여 넣을 수도 있어요.'
              : '작업을 한 줄씩 적으면 순서대로 연결됩니다. 여러 줄을 붙여 넣어도 됩니다.'}
          </p>
          <label className="firstName101">
            절차 이름
            <input
              aria-label="절차 이름"
              placeholder="예) 교대 전 설비 점검"
              value={defaultName ? '' : name}
              maxLength={120}
              onChange={(e) =>
                change(
                  (d) => {
                    d.name = e.target.value
                  },
                  false,
                  'procedureTitle101',
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  task.current?.focus()
                }
              }}
            />
          </label>
        </>
      )}
      {chooseEnd && (
        <label className="tailChoice101">
          연결할 위치
          <select
            aria-label="연결할 위치"
            value={tail?.job.id || ''}
            onChange={(e) => base(e.target.value)}
          >
            {parent.map((x) => (
              <option value={x.job.id} key={x.job.id}>
                {fmtName(x)} 다음
              </option>
            ))}
          </select>
        </label>
      )}
      {creating && (
        <div className="entryStage101">
          <Layers size={16} />
          <input
            aria-label="추가할 단계 이름"
            placeholder="새 단계 이름"
            maxLength={70}
            ref={stageName}
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                task.current?.focus()
              }
            }}
          />
          <button
            title="단계 없이 추가"
            aria-label="단계 없이 추가"
            onClick={() => {
              create(false)
              warn('')
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {opening && inline && (
        <label className="firstTaskLabel102" htmlFor="taskInput102">
          첫 작업
        </label>
      )}
      <form className="addRow101" onSubmit={add}>
        <Plus size={16} />
        {batch ? (
          <div className="pasteRows101">
            <b>{batch.length}개 작업</b>
            <ol>
              {batch.slice(0, 5).map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            {batch.length > 5 && <small>외 {batch.length - 5}개</small>}
            <button
              type="button"
              onClick={() => {
                many(null)
                focusNext()
              }}
            >
              붙여넣기 취소
            </button>
          </div>
        ) : (
          <input
            id={inline ? 'taskInput102' : undefined}
            aria-label={opening ? '첫 작업 이름' : '다음 작업 이름'}
            placeholder={
              opening
                ? inline
                  ? '예) 설비 상태 확인'
                  : '첫 작업 이름을 입력하세요'
                : (tail?.no || '') + (rail ? ' 뒤에 작업 추가' : ' 뒤에 작업 이름 입력')
            }
            value={title}
            ref={task}
            maxLength={80}
            onChange={(e) => {
              warn('')
              type(e.target.value)
            }}
            onPaste={(e) => {
              const names =
                e.clipboardData
                  ?.getData('text/plain')
                  ?.split(/\r?\n/)
                  .map((x) => x.trim())
                  .filter(Boolean) || []
              if (names.length < 2) return
              e.preventDefault()
              if (names.length > 100 || names.some((x) => x.length > 80 || x.includes('\t')))
                return warn('작업 이름을 한 줄에 하나씩, 80자 이내로 100개까지 붙여 넣을 수 있어요.')
              many(names)
              warn('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault()
            }}
          />
        )}
        <button
          type="submit"
          aria-label={rail && !batch ? (opening ? '첫 작업 추가' : '다음 작업 추가') : undefined}
          title={inline ? '순서대로 연결해 추가' : '행 추가'}
          className="newLine101"
          disabled={!batch && !title.trim()}
        >
          {inline
            ? batch
              ? batch.length + '개 추가'
              : rail
                ? ''
                : opening
                  ? '첫 작업 추가'
                  : '이어서 추가'
            : batch
              ? batch.length + '행 추가'
              : '행 추가'}{' '}
          <CornerDownLeft size={14} />
        </button>
      </form>
      {error && (
        <p className="rowError101" role="alert">
          {error}
        </p>
      )}
      <div className="entryHint101">
        {!creating && (
          <button
            type="button"
            aria-label="새 단계 추가"
            onClick={() => {
              create(true)
              requestAnimationFrame(() => stageName.current?.focus())
            }}
          >
            <Layers size={14} />새 단계 추가
          </button>
        )}
        {onList100 && !rail && (
          <button type="button" onClick={() => onList100()}>
            <ListPlus size={15} />
            목록으로 입력
          </button>
        )}
        {opening ? <span>단계는 나중에 묶어도 됩니다.</span> : !rail && <span>Enter로 계속 작성</span>}
      </div>
      {opening && !batch && !creating && ctx.openRegistrationPanel && (
        <div className="startApi104">
          <button
            type="button"
            onClick={() => {
              if (title.trim() && !add()) return
              ctx.openRegistrationPanel()
            }}
          >
            <Link2 size={16} />
            {title.trim() ? '첫 작업에 새 API 연결' : '새 API로 첫 작업 만들기'}
            <ArrowRight size={15} />
          </button>
        </div>
      )}
    </div>
  )
}
function Move101({ move, clear, previewMove }) {
  const ctx = useFlow(),
    { f, free: a, def } = ctx
  const current = f.byJob[move.from]
  if (!current) return null
  const index = f.jobs.indexOf(current)
  return (
    <div className="moving101">
      <div className="moveHead101">
        <MoveVertical size={14} />
        <b>{fmtName(current)}</b>
        <button
          aria-label="한 행 위로"
          disabled={!index}
          onClick={() => previewMove(move.from, f.jobs[index - 1]?.job.id)}
        >
          <ArrowUp size={14} />
          위로
        </button>
        <button
          aria-label="한 행 아래로"
          disabled={index === f.jobs.length - 1}
          onClick={() => previewMove(move.from, f.jobs[index + 1]?.job.id)}
        >
          <ArrowDown size={14} />
          아래로
        </button>
        <button aria-label="순서 이동 취소" onClick={clear}>
          <X size={15} />
        </button>
      </div>
      {move.error ? (
        <p role="alert" className="rowError101">
          {move.error}
        </p>
      ) : move.d ? (
        <div className="delta101">
          <div>
            <small>현재</small>
            <span>{move.before}</span>
            <small>이동 후</small>
            <b>{move.after}</b>
          </div>
          <button
            className="primary101"
            onClick={() => {
              if (move.base !== def) return clear()
              if (
                a.commit(
                  (d) => {
                    Object.assign(d, move.d)
                  },
                  move.from,
                  '작업 순서와 연결을 함께 변경했어요.',
                )
              )
                clear()
            }}
          >
            순서 적용
          </button>
        </div>
      ) : (
        <p>이동할 방향을 고르면 바뀔 순서가 표시됩니다.</p>
      )}
    </div>
  )
}
function EditBar101({ fallback: Controls, box, move, clear, previewMove }) {
  const ctx = useFlow()
  const { free: a, f, j, rename, phone } = ctx
  if (!a?.editable) return <></>
  if (a.multi || a.pending) return <Controls />
  if (move) return <Move101 {...{ move, clear, previewMove }} />
  const here = j || f.jobs.at(-1),
    k = here?.job.id
  if (!k) return <></>
  const branching = here.job.route.mode === 'branch'
  return (
    <div className="lineTools101">
      <button
        className="primary101"
        aria-label="작업 추가"
        title={fmtName(here) + ' 다음에 작업 추가'}
        onClick={() => a.more(k)}
      >
        <Plus size={15} />
        <span>{here.no} 뒤에 추가</span>
      </button>
      <button aria-label={branching ? '분기 수정' : '분기 추가'} onClick={() => action101(ctx, k)}>
        <GitBranch size={15} />
        <span>분기 {branching ? '수정' : '추가'}</span>
      </button>
      <button title="도착할 작업을 클릭해 연결" aria-label="선 연결" onClick={() => a.begin(k)}>
        <Link2 size={15} />
        <span>선 연결</span>
      </button>
      <button aria-label="여러 작업 선택" title="여러 작업을 선택해 단계로 묶기" onClick={a.startMulti}>
        <Group size={15} />
        <span>단계로 묶기</span>
      </button>
      <i />
      <button aria-label="순서 이동" title="작업 순서 이동" onClick={() => previewMove(k)}>
        <MoveVertical size={16} />
        <span className="optional101">순서 이동</span>
      </button>
      <button aria-label="선택한 작업 삭제" title={fmtName(here) + ' 삭제'} onClick={() => a.remove([k])}>
        <Trash2 size={15} />
      </button>
    </div>
  )
}
function Foot101({ freeLayout, flip }) {
  const { free: a, publishedView, p, f, trial, design, select } = useFlow()
  const message = a?.note || design?.note
  return (
    <footer className="mapBar79 footSheet101">
      {publishedView ? (
        <GuideFooter />
      ) : trial ? (
        <span>{trial.summary || '시험 진행 중'}</span>
      ) : (
        <>
          <button className="sheetInfo101" onClick={() => select('root')}>
            <FileText size={14} />
            절차 정보
          </button>
          {message ? (
            <span className="notice101" role="status">
              {message}
            </span>
          ) : (
            <span>
              {workSize100(p.stages, f.jobs.length)}
              <i className="footExtra101"> · 다음 작업을 눌러 경로 수정</i>
            </span>
          )}
        </>
      )}
      <i />
      <button
        type="button"
        className="layoutButton101"
        title={freeLayout ? '행과 연결을 함께 편집하기' : '같은 절차를 자유 배치로 보기'}
        onClick={flip}
      >
        {freeLayout ? <Rows3 size={15} /> : <Network size={15} />}
        <span>{freeLayout ? 'GSOP 표' : '카드 배치'}</span>
      </button>
    </footer>
  )
}
const origin = { x: 0, y: 0, zoom: 1 }
export default function Sheet101({ Toolbar, Frame, Controls, flipLayout }) {
  const ctx = useFlow()
  const { free: a, p, f, def, j, id, trial, publishedView: pub, select, design, phone } = ctx
  const [expand, toggle] = useState(true),
    [folded, collapse] = useState([])
  const [width, resize] = useState(() =>
    Math.max(270, Math.min(1090, window.innerWidth - (phone ? 0 : window.innerWidth > 1260 ? 710 : 565))),
  )
  const [drag, dragged] = useState(''),
    [drop, hover] = useState(''),
    [move, reorder] = useState(null)
  const box = useRef(),
    connect = useRef(null),
    grabbing = useRef('')
  const focus = j?.job.id,
    can = !!a?.editable
  const showInfo = !pub || pub.links
  const layout = useMemo(
    () => layout101(f, { width, editing: can, expand, folded, visibleLinks: showInfo }),
    [f, width, can, expand, folded, showInfo],
  )
  const trace = a?.readTrace || pub?.readTrace || design?.caseTrace?.order
  const live = useMemo(() => graphReachable(p), [p])
  const flip = (id) =>
    collapse((keys) => (keys.includes(id) ? keys.filter((x) => x !== id) : [...keys, id]))
  const lastFocus = useRef('')
  function locate(k, ifNeeded = true, smooth = true) {
    const n = layout.tasks.get(k) || layout.items.find((x) => x.stage?.id === k)
    const el = box.current
    if (!n || !el) return
    const top = n.y + 36
    if (ifNeeded && top >= el.scrollTop + 36 && top + n.h < el.scrollTop + el.clientHeight - 10) return
    el.scrollTo({
      top: Math.max(0, top - 90),
      behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto',
    })
  }
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      if (el.clientWidth) resize(el.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (box.current) box.current.locateTask100 = locate
  })
  useEffect(() => {
    if (move && move.base !== def) reorder(null)
  }, [def])
  useEffect(() => {
    if (!focus || lastFocus.current === focus) return
    lastFocus.current = focus
    if (pub?.unit?.busy && pub.unit.followProgress?.current === false) return
    const stage = f.byJob[focus]?.stage?.id
    if (folded.includes(stage)) collapse((keys) => keys.filter((k) => k !== stage))
    const tick = requestAnimationFrame(() => locate(focus, true))
    return () => cancelAnimationFrame(tick)
  }, [focus, ctx.jump])
  useEffect(() => {
    if (trial?.active || pub?.unit?.busy) collapse([])
  }, [!!trial?.active, !!pub?.unit?.busy])
  if (a)
    a.commands.current = { locate, home: () => box.current?.scrollTo({ top: 0 }), positions: () => ({}) }
  function jump() {
    if (pub?.unit) pub.unit.followProgress.current = true
    const k = pub?.unit?.activeKey || trial?.active || focus || f.jobs[0]?.job.id
    collapse([])
    if (k)
      requestAnimationFrame(() => {
        const row = box.current?.querySelector('[data-key100="' + CSS.escape(k) + '"]')
        row ? row.scrollIntoView({ block: 'center' }) : locate(k, false)
      })
  }
  function previewMove(from, to) {
    if (!can || a.check()) return
    if (!to || from === to) {
      reorder({ from, base: def })
      return
    }
    try {
      reorder({ ...moveRows101(def, from, to, p.ops), base: def })
    } catch (e) {
      reorder({ from, base: def, error: e.message })
    }
  }
  function beginDrag(e, k) {
    if (!can || a.check()) {
      e.preventDefault()
      return
    }
    e.dataTransfer?.setData('application/ees-row', k)
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
    grabbing.current = k
    dragged(k)
  }
  function stopDrag() {
    grabbing.current = ''
    dragged('')
    hover('')
  }
  function tryDrop(e, k) {
    if (!grabbing.current) return
    e.preventDefault()
    e.stopPropagation()
    if (k !== grabbing.current) hover(k)
  }
  function onDrop(e, k) {
    if (!grabbing.current) return
    e.preventDefault()
    e.stopPropagation()
    const source = grabbing.current
    stopDrag()
    if (source !== k) previewMove(source, k)
  }
  const startConnection = (ev, { nodeId, handleId }) => {
    if (!can) return
    const path = layout.tasks.get(nodeId)?.paths.find((x) => 's' + x.key === handleId)
    if (!path) return
    connect.current = { from: nodeId, to: path.to, ids: path.ids }
    a.setDragging(nodeId)
  }
  const finishConnection = (ev) => {
    const intent = connect.current
    connect.current = null
    if (!can) return
    a.setDragging('')
    if (!intent) return
    const pt = ev.changedTouches?.[0] || ev
    const dest = document.elementFromPoint?.(pt.clientX, pt.clientY)?.closest('[data-key100]')
      ?.dataset.key100
    if (dest && dest !== intent.from) a.connect(intent, dest)
    else if (!dest) a.notice('선을 놓을 작업 위로 끌거나 ‘선 연결’을 누르세요.')
  }
  const nodes = layout.items.map((n) => {
    const stage = n.kind === 'stage',
      w = stage ? width : layout.w
    const handles = stage
      ? undefined
      : [
          ...n.in.map((e) => ({
            type: 'target',
            id: 't' + e.key,
            position: 'right',
            x: w - 4,
            y: e.ty0 - 4,
            width: 8,
            height: 8,
          })),
          ...n.paths.map((e, i) => ({
            type: 'source',
            id: 's' + e.key,
            position: 'right',
            x: w - 5,
            y: n.pathY + (i + 0.5) * n.step - 5,
            width: 10,
            height: 10,
          })),
          {
            type: 'target',
            id: 'target101',
            position: 'left',
            x: -4,
            y: n.h / 2 - 4,
            width: 8,
            height: 8,
          },
        ]
    return {
      id: n.id,
      type: stage ? 'section101' : 'job101',
      position: { x: 0, y: n.y },
      width: w,
      height: n.h,
      initialWidth: w,
      initialHeight: n.h,
      handles,
      draggable: false,
      selectable: false,
      focusable: false,
      connectable: can,
      ariaLabel: stage ? n.stage.title : fmtName(n.entry),
      data: {
        n,
        flip,
        can,
        expand,
        showInfo,
        unlinked: can && !live.has(n.id),
        dim: !stage && !!trace && !trace.includes(n.id),
        markedPath: trace?.includes(n.id),
        preview: trace,
        drag,
        drop,
        beginDrag,
        stopDrag,
        onDrop,
        tryDrop,
        previewMove,
      },
    }
  })
  const edges = layout.edges.map((e) => {
    const taken =
      trial?.jobs?.[e.from]?.to === e.to ||
      (trace?.includes(e.from) && trace[trace.indexOf(e.from) + 1] === e.to)
    const active = e.from === focus || e.to === focus
    return {
      id: e.key,
      type: 'sheet101',
      source: e.from,
      target: e.to,
      sourceHandle: 's' + e.key,
      targetHandle: 't' + e.key,
      focusable: false,
      selectable: false,
      animated: false,
      zIndex: taken ? 5 : active ? 4 : 2,
      data: { edge: e, can, taken, active, faint: !!trace && !taken },
    }
  })
  const n = f.jobs.length
  return (
    <Frame
      toolbar={
        <Toolbar
          tracker={j?.i || 0}
          openList={expand}
          toggleList={() => toggle((x) => !x)}
          highlight={jump}
        />
      }
      box={box}
      keptCount={n}
      expand={expand}
      tools100={
        <EditBar101
          fallback={Controls}
          box={box}
          move={can && move}
          clear={() => reorder(null)}
          previewMove={previewMove}
        />
      }
      bar100={<Foot101 flip={flipLayout} />}
    >
      <div
        className={
          'canvas79 sheet101 ' +
          (can ? 'editable101 ' : '') +
          (a?.dragging || a?.pending ? 'linking101 ' : '') +
          (layout.compact ? 'compact101 ' : '') +
          (layout.mobile ? 'mobile101 ' : '') +
          (a?.multi ? 'multi101 ' : '')
        }
        ref={box}
        role="region"
        tabIndex={0}
        aria-label="GSOP 작업 흐름"
        style={{ '--lanes101': layout.gutter + 'px' }}
      >
        {!!n && (
          <>
            <div className="colHeads101">
              <span>순서 · 작업</span>
              <span>
                수행 방법 <i>· API</i>
              </span>
              <span>다음 작업</span>
            </div>
            <div className="sheetBody101" style={{ width, height: Math.max(1, layout.height) }}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodes101}
                edgeTypes={edges101}
                nodeOrigin={[0, 0]}
                nodesDraggable={false}
                nodesConnectable={can}
                elementsSelectable={false}
                nodesFocusable={false}
                edgesFocusable={false}
                panOnDrag={false}
                panOnScroll={false}
                preventScrolling={false}
                zoomOnScroll={false}
                zoomOnDoubleClick={false}
                zoomOnPinch={false}
                minZoom={1}
                maxZoom={1}
                defaultViewport={origin}
                autoPanOnNodeDrag={false}
                autoPanOnConnect={false}
                connectOnClick={false}
                connectionLineType={ConnectionLineType.SmoothStep}
                connectionLineStyle={{ stroke: 'var(--act101)', strokeWidth: 2 }}
                deleteKeyCode={null}
                zoomActivationKeyCode={null}
                panActivationKeyCode={null}
                selectionKeyCode={null}
                onConnectStart={startConnection}
                onConnect={(c) => {
                  if (connect.current) {
                    const spec = connect.current
                    connect.current = null
                    a.connect(spec, c.target)
                  }
                }}
                onConnectEnd={finishConnection}
                proOptions={{ hideAttribution: true }}
              />
            </div>
          </>
        )}
        <Insert101 box={box} />
        {can && a.pending && (
          <div role="status" className="connect101">
            도착할 작업을 선택하세요.
          </div>
        )}
      </div>
    </Frame>
  )
}
