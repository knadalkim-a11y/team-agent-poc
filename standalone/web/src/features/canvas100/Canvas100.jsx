import Sheet101, { Insert101 } from './Sheet101.jsx'
import { action101 } from './SheetRows101.jsx'
import { useLayoutEffect, useEffect, useState, useRef, useMemo, useCallback } from 'react'
import {
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useReactFlow,
  useUpdateNodeInternals,
  Background,
  BackgroundVariant,
  PanOnScrollMode,
  ConnectionLineType,
} from '@xyflow/react'
import {
  ArrowDown,
  ChevronsDownUp,
  ChevronsUpDown,
  List,
  Settings2,
  Plus,
  Minus,
  Scan,
  Group,
  Move,
  GitBranch,
  Check,
  X,
  ListPlus,
  Link2,
  SquareDashedMousePointer,
  CheckSquare,
  Play,
  FileText,
  AlignHorizontalJustifyCenter,
  Braces,
  Trash2,
  Workflow,
} from 'lucide-react'
import { stageGroups100 } from '../../domain/graph/free100.js'
import { graphReachable } from '../../domain/graph/routing.js'
import { useFlow } from '../../shared/FlowContext.jsx'
import { GuideFooter } from '../graph/Details.jsx'
import { draw100 } from './Outline100.jsx'
import { nodes100, edges100 } from './Objects100.jsx'
import { align100 } from './align100.js'
import { geometry100, placeLines100, vacancy, cardWidth114 } from './geometry100.js'

const EMPTY = {}
// Fit the whole graph while the 34px controls still have at least 24 screen pixels.
const DETAIL_ZOOM = 0.75
const fitZoom = (box, bounds) =>
  Math.min(1, (box.clientWidth - 20) / bounds.w, (box.clientHeight - 18) / bounds.h)
const speed = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200)
const client = (e) => ({
  x: e.clientX ?? e.changedTouches?.[0]?.clientX ?? 0,
  y: e.clientY ?? e.changedTouches?.[0]?.clientY ?? 0,
})
// A partly hidden play button should not fire if the user tries to pan from
// the edge. Off-screen controls stay focusable so keyboard focus can reveal them.
function useCanvasEdge(box) {
  useEffect(() => {
    const root = box.current
    if (!root || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, intersectionRect: r, intersectionRatio: ratio } of entries) {
          const small = ratio > 0 && ratio < 0.999 && (r.width < 24 || r.height < 24)
          // Keyboard focus on the task/API title can still reveal the card.
          target.toggleAttribute('data-partial100', small)
          if (!target.isConnected) observer.unobserve(target)
        }
      },
      { root, threshold: [0, 0.25, 0.5, 0.75, 0.9, 0.999, 1] },
    )
    function track(node, subscribe) {
      if (node.nodeType !== 1) return
      if (node.matches('button')) subscribe(node)
      node.querySelectorAll('button').forEach(subscribe)
    }
    const add = (node) => observer.observe(node)
    const remove = (node) => observer.unobserve(node)
    const changes = new MutationObserver((records) => {
      for (const r of records) {
        r.removedNodes.forEach((node) => track(node, remove))
        r.addedNodes.forEach((node) => track(node, add))
      }
    })
    track(root, add)
    changes.observe(root, { childList: true, subtree: true })
    // In a pointer viewport hide clipped action fragments. Restore native
    // tab order *before* focus moves, so even a one-pixel fragment can be
    // reached by keyboard and brought fully into view by onFocusCapture.
    function keyboard(event) {
      if (event.key !== 'Tab') return
      root.dataset.keyboard100 = ''
    }
    function pointer() {
      delete root.dataset.keyboard100
    }
    document.addEventListener('keydown', keyboard, true)
    root.addEventListener('pointerdown', pointer, true)
    return () => {
      document.removeEventListener('keydown', keyboard, true)
      root.removeEventListener('pointerdown', pointer, true)
      changes.disconnect()
      observer.disconnect()
    }
  }, [box])
}
function Tools100() {
  const ctx = useFlow()
  const { free: a, f, design, phone, select, j, rename, nameHere, openPanel, focusMap, cardMode } = ctx
  if (!a?.editable) return null
  const count = a.selected.length
  if (a.pending) {
    const n = f.byJob[a.pending.from]
    return (
      <div className="actions100 linking100">
        <Link2 size={15} />
        <b>{n?.job.title}</b>
        <span>도착할 작업을 클릭하세요</span>
        <i />
        {n?.job.route.mode === 'end' && (
          <button onClick={() => a.more(a.pending.from)}>
            <Plus size={15} /> 새 작업에 연결
          </button>
        )}
        <button onClick={() => a.open('line', a.pending)}>
          <RowsIcon />
          목록에서 선택
        </button>
        <button onClick={a.dismiss} aria-label="연결 취소">
          <X size={15} />
          취소
        </button>
      </div>
    )
  }
  return (
    <div className={'actions100' + (cardMode && j && !rename ? ' activeTools102' : '')}>
      {a.multi ? (
        <>
          <CheckSquare size={16} />
          <b>{count}개 선택</b>
          <span className="toolAdvice100">작업을 눌러 추가 선택</span>
          <i />
          <button disabled={!count} className="primary100" onClick={() => a.group()}>
            <Group size={15} />
            단계로 묶기
          </button>
          <button aria-label="선택 작업 삭제" disabled={!count} onClick={() => a.remove()}>
            <Trash2 size={15} />
          </button>
          <button onClick={a.dismiss} aria-label="여러 선택 취소">
            <X size={15} />
          </button>
        </>
      ) : (
        <>
          <button
            className="primary100"
            draggable
            onDragStart={draw100}
            onClick={() => a.add()}
            title="독립 작업 추가 · 클릭하거나 캔버스로 끌어 놓기"
          >
            <Plus size={16} />
            작업 추가
          </button>
          {cardMode && j && !rename && (
            <>
              {!j.job.apis.length && !j.job.step.node?.api_binding && (
                <button
                  className="apiAction102"
                  title={j.job.title + '에 API 연결'}
                  onClick={() => {
                    if (!a.check()) {
                      a.clear()
                      ctx.openPicker(j.job.id)
                    }
                  }}
                >
                  <Braces size={15} />
                  API 연결
                </button>
              )}
              <button
                className="forkAction102"
                title={j.job.title + ' 다음 경로 설정'}
                onClick={() => action101(ctx, j.job.id)}
              >
                <GitBranch size={15} />
                {j.job.route.mode === 'branch' ? '분기 수정' : '분기 추가'}
              </button>
              <button
                className="connectAction100"
                onClick={() => a.begin(j.job.id)}
                title="두 작업을 차례로 눌러 연결"
              >
                <Link2 size={15} />선 연결
              </button>
              <i />
            </>
          )}
          <button
            aria-label="여러 작업 선택"
            disabled={!f.jobs.length}
            aria-pressed={false}
            title="여러 작업 선택 · Shift + 클릭"
            onClick={a.startMulti}
          >
            <SquareDashedMousePointer size={15} />
            <span>여러 작업 선택</span>
          </button>
          <button
            aria-label="자동 정렬"
            disabled={!f.jobs.length}
            onClick={a.reset}
            title="연결 순서대로 정리 · Ctrl + Z로 되돌리기"
          >
            <Workflow size={15} />
            <span>자동 정렬</span>
          </button>
          <i />
          <span className="toolAdvice100">
            <Move size={13} />
            카드 이동
          </span>
          <span className="toolAdvice100 connectTip100">
            <ArrowDown size={13} />
            아래 점에서 연결
          </span>
          {!cardMode && !!j && !rename && (
            <button
              className="connectAction100"
              onClick={() => a.begin(j.job.id)}
              title="두 작업을 차례로 눌러 연결"
            >
              <Link2 size={15} />선 연결
            </button>
          )}
        </>
      )}
    </div>
  )
}
function RowsIcon() {
  return <ListPlus size={14} />
}
function Rail100({ zoom, home, fit, change, guidance, flipLayout, expand, toggleList }) {
  const { publishedView, trial, select, free: a, f, design, model, graph116 } = useFlow()
  const message = a?.dragging ? guidance : a?.note || design?.note || guidance
  return (
    <footer className="mapBar79 footCanvas100">
      {graph116 ? (
        <>
          <button title="전달 목록" onClick={graph116.transfers}>
            <List size={16} /> <span>전달 목록</span>
          </button>
          <button aria-label={expand ? 'API 접기' : 'API 펼치기'} onClick={toggleList}>
            {expand ? <ChevronsDownUp size={16} /> : <ChevronsUpDown size={16} />}
            <span>{expand ? '접기' : '펼치기'}</span>
          </button>
          <button title="분기, 경로, 자동 정렬, GSOP 표" onClick={() => graph116.advanced()}>
            <Settings2 size={16} />
            <span>그래프 도구</span>
          </button>
          {message && (
            <span role="status" className="toast100" title={message}>
              {message}
            </span>
          )}
        </>
      ) : (
        <>
          <button type="button" className="layoutButton101" title="행과 연결로 편집" onClick={flipLayout}>
            <ListPlus size={15} />
            GSOP 표
          </button>
          {publishedView ? (
            <GuideFooter />
          ) : trial ? (
            <span className="trialFoot80">
              <Play size={13} /> {trial.summary || '실행 중'}
            </span>
          ) : (
            <>
              <button onClick={() => select('root')} className="info100">
                <FileText size={15} />
                절차 정보
              </button>
              {!trial && !!model?.count && (
                <span className="previewCount81">API 호출 {model.count}회</span>
              )}
              {message ? (
                <span
                  className={a?.dragging ? 'toast100 dragMsg100' : 'toast100'}
                  role="status"
                  title={message}
                >
                  {message}
                </span>
              ) : (
                <>
                  <span className="keyNote100">
                    <ArrowDown size={13} />
                    순서
                  </span>
                  <span className="keyNote100 cond100">
                    <GitBranch size={13} />
                    조건
                  </span>
                  <span className="keyNote100 data100">
                    <Link2 size={13} />
                    데이터
                  </span>
                </>
              )}
            </>
          )}
        </>
      )}
      <div className="zoom100">
        <button aria-label="화면에 맞추기" title="모든 작업이 보이게 맞추기" onClick={fit}>
          <Scan size={15} />
        </button>
        <button aria-label="폭 맞추기" title="읽기 좋은 너비로 정렬" onClick={home}>
          <AlignHorizontalJustifyCenter size={15} />
        </button>
        <span />
        <button aria-label="축소" onClick={() => change(Math.max(0.18, zoom - 0.1))}>
          <Minus size={15} />
        </button>
        <button
          title="100%로 보기"
          aria-label={Math.round(zoom * 100) + '% · 원래 크기로'}
          onClick={() => change(1)}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button aria-label="확대" onClick={() => change(Math.min(2, zoom + 0.1))}>
          <Plus size={15} />
        </button>
      </div>
    </footer>
  )
}
function Empty100() {
  return (
    <div
      className="start102 inputHost102 nodrag nopan nowheel"
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Insert101 mode="start" />
    </div>
  )
}
function View100({ Toolbar, Frame, flipLayout, camera }) {
  const flow = useFlow()
  const { p, f, free: a, trial, design, def, publishedView, zoom, setZoom, j, id, phone, select } = flow
  const shared = !!flow.graph116
  const cardFlow = shared || def?.canvas100?.view === 'data' || !!publishedView?.proc?.data_flow
  const graphKey = f.jobs.map((n) => n.job.id).join('|')
  const retain = camera.current?.key === graphKey && camera.current?.focus === j?.job.id
  // Use the same geometry in both modes. Show both ends of a short hand-off.
  const [expand, setExpand] = useState(() =>
    retain ? camera.current.expand : cardFlow || (!phone && p.steps.length <= 3 && f.apis.length <= 2),
  )
  const [zoomed, displayZoom] = useState(zoom || 1)
  const [folded, hide] = useState([])
  const [sizes, measure] = useState({})
  const [pending, transient] = useState(EMPTY)
  const [guides, showGuides] = useState([])
  const [canvasWidth, width] = useState(0)
  const [canvasHeight, height] = useState(0)
  const [ready, init] = useState(false)
  const box = useRef(),
    rf = useReactFlow()
  const intention = useRef('auto')
  const dragRef = useRef(),
    connection = useRef(),
    beforeClick = useRef(0),
    pointing = useRef()
  const can = !!a?.editable
  const overview =
    zoomed < DETAIL_ZOOM &&
    (phone || intention.current === 'auto') &&
    !a?.pending &&
    !a?.multi &&
    !flow.rename
  const xy = p.canvas100?.xy || def?.canvas100?.xy || EMPTY
  const groups = useMemo(() => a?.groups || stageGroups100(p), [p, a?.groups])
  const closed = a?.folded || folded
  const compact = phone
  const available = shared ? canvasWidth : 0
  const stepGap = canvasHeight <= 675 ? 23 : 25
  const insertWidth = cardFlow ? cardWidth114(compact) : 248
  const layout = useMemo(
    () =>
      geometry100({
        f,
        groups,
        xy,
        sizes,
        expand,
        folded: closed,
        delta: pending,
        compact,
        cardFlow,
        available,
        stepGap,
      }),
    [f, groups, xy, sizes, expand, closed, pending, compact, cardFlow, available, stepGap],
  )
  useCanvasEdge(box)
  const view = useRef(null)
  view.current = layout
  const showLinks = !publishedView || publishedView.links
  const routes = useMemo(() => placeLines100(layout, showLinks), [layout, showLinks])
  const active = useMemo(() => graphReachable(p), [p])
  const trace = design?.caseTrace
  const played = a?.readTrace || publishedView?.readTrace || trace?.order
  const focus = j?.job.id
  const willDrag = can && !design?.staged && !a.editing && !a.pending && !flow.rename
  const toggleStage = a?.flip
  const fold = useCallback(
    (id) => {
      if (toggleStage) toggleStage(id)
      else hide((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))
    },
    [toggleStage],
  )
  function home(whole = false, animate = false) {
    const b = box.current,
      shape = view.current.bounds
    if (!b || !b.clientWidth || !b.clientHeight) return
    const all = fitZoom(b, shape)
    const across = Math.max(phone ? 0.42 : 0.51, Math.min(1, (b.clientWidth - 16) / shape.w))
    // Prefer fitting a short procedure in full, but never reduce a long list to miniature text.
    const nextZoom = whole ? Math.max(0.18, all) : all >= DETAIL_ZOOM ? all : across
    const z = Math.floor(nextZoom * 100 + 0.00001) / 100
    const x = b.clientWidth / 2 - (shape.x + shape.w / 2) * z,
      y =
        whole || (shared && shape.h * z <= b.clientHeight - 18)
          ? (b.clientHeight - shape.h * z) / 2 - shape.y * z
          : (shape.h * z > b.clientHeight - 26 ? 8 : 12) - shape.y * z
    intention.current = whole ? 'fit' : 'auto'
    if (!animate) displayZoom(z)
    rf.setViewport({ x, y, zoom: z }, { duration: animate ? speed() : 0 })
  }
  const locate = useCallback(
    (k, local = false, animate = true) => {
      const cur = view.current
      const r = cur.visible[cur.alias[k] || k]
      const b = box.current
      if (!r || !b || !b.clientWidth || !b.clientHeight) return
      // React Flow can report its previous viewport for a frame while a
      // review opens. Let the automatic fit finish instead of pinning one
      // branch off-centre. Explicit jumps, zooms and long graphs still pan.
      if (local && intention.current === 'auto' && fitZoom(b, cur.bounds) >= DETAIL_ZOOM) return
      const vp = rf.getViewport(),
        z = vp.zoom
      if (
        local &&
        z >= DETAIL_ZOOM &&
        r.x * z + vp.x > 8 &&
        (r.x + r.w) * z + vp.x < b.clientWidth - 8 &&
        r.y * z + vp.y > 27 &&
        (r.y + r.h) * z + vp.y < b.clientHeight - 36
      )
        return
      const next = Math.max(z, Math.min(0.92, (b.clientWidth - 32) / r.w))
      const x = b.clientWidth / 2 - (r.x + r.w / 2) * next
      const y = Math.max(38, Math.min((b.clientHeight - r.h * next) * 0.37, 154)) - r.y * next
      intention.current = 'manual'
      rf.setViewport({ x, y, zoom: next }, { duration: animate ? speed() : 0 })
    },
    [rf],
  )
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    let prev = 0
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== prev) {
        width(el.clientWidth)
        prev = el.clientWidth
      }
      height(el.clientHeight)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const dims = [layout.bounds.x, layout.bounds.y, layout.bounds.w, layout.bounds.h].join('|')
  useLayoutEffect(() => {
    if (!ready || !canvasWidth || dragRef.current || pending !== EMPTY) return
    if (camera.current) {
      const saved = camera.current
      camera.current = null
      if (
        retain &&
        Math.abs(canvasWidth - saved.width) < 3 &&
        Math.abs(canvasHeight - saved.height) < 3
      ) {
        intention.current = saved.mode
        rf.setViewport(saved.position)
        displayZoom(saved.position.zoom)
        setZoom(saved.position.zoom)
        return
      }
    }
    if (intention.current !== 'manual') home(intention.current === 'fit')
  }, [ready, canvasWidth, canvasHeight, dims])
  useLayoutEffect(() => {
    if (box.current) box.current.locateTask100 = locate
  })
  const lastFocus = useRef(focus === p.steps[0]?.key ? focus : null)
  const runUnit = publishedView?.unit || flow.executionUnit
  const underway = runUnit?.busy
  useEffect(() => {
    if (underway) hide([])
  }, [!!underway])
  const key = runUnit?.activeKey || trial?.active
  useLayoutEffect(() => {
    if (!ready || !focus) return
    if (lastFocus.current === focus && !key) return
    const opening = lastFocus.current === null
    lastFocus.current = focus
    if (key && runUnit?.followProgress?.current === false) return
    // A draft can open on the final step. Reveal it before paint, so a
    // queued pan cannot pull subsequent keyboard focus back to that step.
    if (opening) {
      if (!box.current?.contains(document.activeElement)) locate(focus, true, false)
      return
    }
    const frame = requestAnimationFrame(() => locate(focus, true))
    return () => cancelAnimationFrame(frame)
  }, [focus, key, ready, runUnit?.runPosition])
  const panelSize = useRef('')
  useEffect(() => {
    if (!ready || !canvasWidth || !canvasHeight) return
    const dims = canvasWidth + '-' + canvasHeight
    if (dims === panelSize.current) return
    panelSize.current = dims
    if (!key || runUnit?.followProgress?.current === false || dragRef.current) return
    const tick = requestAnimationFrame(() => locate(key, true, false))
    return () => cancelAnimationFrame(tick)
  }, [ready, canvasWidth, canvasHeight, key])
  function next(k) {
    const r = view.current.rects[k],
      el = box.current
    if (!el) return null
    const vp = rf.getViewport()
    const center = {
      x: (el.clientWidth / 2 - vp.x) / vp.zoom - insertWidth / 2,
      y: (el.clientHeight * 0.42 - vp.y) / vp.zoom - 34,
    }
    if (!r) return center
    if ((r.y + r.h) * vp.zoom + vp.y < 0 || r.y * vp.zoom + vp.y > el.clientHeight) return center
    return { x: r.x + r.w / 2 - insertWidth / 2, y: r.y + r.h + (cardFlow ? 42 : 116) }
  }
  if (a)
    a.commands.current = {
      home,
      locate,
      next,
      between: (from, to) => {
        const x = layout.rects[from],
          y = layout.rects[to]
        return x && y
          ? {
              x: (x.x + x.w / 2 + y.x + y.w / 2) / 2 - (cardFlow ? insertWidth / 2 : 172),
              y: (x.y + x.h + y.y) / 2 - 42,
            }
          : next(from)
      },
      positions: () =>
        Object.fromEntries(
          Object.entries(view.current.rects).map(([k, b]) => [k, { x: b.x, y: b.y, w: b.w }]),
        ),
      place: (pos, except) => vacancy(view.current.rects, pos, except, insertWidth),
    }
  function jump() {
    if (runUnit) runUnit.followProgress.current = true
    locate(key || focus || p.steps[0]?.key)
  }
  const handleSizes = useCallback((changes) => {
    const dims = changes.filter(
      (x) => x.type === 'dimensions' && x.dimensions && view.current.rects[x.id],
    )
    if (dims.length)
      measure((old) => {
        let changed = false
        const next = { ...old }
        for (const c of dims) {
          const { width: w, height: h } = c.dimensions
          if (w && h && (old[c.id]?.w !== w || old[c.id]?.h !== h)) {
            next[c.id] = { w, h }
            changed = true
          }
        }
        return changed ? next : old
      })
  }, [])
  // At overview scale the whole card is a generous zoom target. Do not
  // expose tiny, overlapping play and delete actions to pointer or keyboard.
  const zoomTask = useCallback(
    (k, keyboard) => {
      locate(k, false, !keyboard)
      if (!keyboard) return
      requestAnimationFrame(() => {
        const el = box.current
        const card = el?.querySelector('[data-key100="' + CSS.escape(k) + '"] .nodeHeader79')
        if (card) card.focus({ preventScroll: true })
        else el?.focus({ preventScroll: true })
      })
    },
    [locate],
  )
  const dragged = dragRef.current?.keys
  const long = f.jobs.length > 24 && !phone
  // Keep controlled arrays stable when the user opens a panel or pans.
  // Resending all measured handles would refresh every node in React Flow.
  const nodes = useMemo(() => {
    const list = layout.blocks.map((b) => ({
      id: b.id,
      type: 'frame100',
      width: b.w,
      height: b.h,
      position: { x: b.x, y: b.y },
      data: { group: b.group, fold, edit: can, overview },
      selectable: false,
      focusable: false,
      draggable: willDrag,
      dragHandle: '.groupHead100',
      zIndex: -2,
    }))
    for (const [k, info] of Object.entries(layout.byKey)) {
      const { x, y, w, h, group } = info.box
      const taken = played?.includes(k)
      const dim = !!played && !taken
      const unlinked = !active.has(k)
      const data = group
        ? { group, fold, edit: can, closed: true, info, overview }
        : {
            info,
            can,
            expand,
            zoomTask: overview ? zoomTask : null,
            first: k === p.steps[0]?.key,
            unlinked,
            taken,
            dim,
          }
      const pins =
        info.outgoing.length > 1 || info.outgoing.some((x) => x.branch)
          ? info.outgoing
          : [{ key: 'new', sx: w / 2, side: info.outgoing[0]?.side }]
      const targets = info.incoming.length ? info.incoming : [{ key: 'new', tx: w / 2 }]
      const handles = [
        ...targets.map((x) => ({
          id: 'in~' + x.key,
          type: 'target',
          position: x.side ? 'left' : 'top',
          x: (x.side ? 0 : x.tx) - 5.5,
          y: (x.side ? h / 2 : 0) - 5.5,
          width: 11,
          height: 11,
        })),
        ...pins.map((x) => ({
          id: x.key,
          type: 'source',
          position: x.side ? 'right' : 'bottom',
          x: (x.side ? w : x.sx) - 9.5,
          y: (x.side ? h / 2 : h) - 9.5,
          width: 19,
          height: 19,
        })),
      ]
      list.push({
        id: k,
        handles,
        type: group ? 'closed100' : 'task100',
        position: { x, y },
        width: w,
        ...(group
          ? { height: h }
          : long && sizes[k]?.w === w
            ? { style: { '--height100': h + 'px', '--paint100': 'auto' } }
            : {}),
        measured: { width: w, height: sizes[k]?.h ?? h },
        data,
        focusable: false,
        selectable: false,
        draggable: willDrag,
        dragHandle: group ? '.groupHead100' : '.nodeHeader79,.dragDots100,.jobFace100 .card80',
        zIndex: dragged?.includes(k) ? 7 : 2,
      })
    }
    return list
  }, [
    layout,
    fold,
    can,
    overview,
    willDrag,
    played,
    active,
    expand,
    zoomTask,
    p.steps,
    dragged,
    long,
    sizes,
  ])
  // ResizeObserver measures the initial handles. If a branch moves a port
  // without resizing its card, refresh only those nodes, in a single batch.
  const refreshPorts = useUpdateNodeInternals()
  const oldPorts = useRef(new Map())
  useLayoutEffect(() => {
    const previous = oldPorts.current,
      next = new Map(),
      changes = []
    for (const n of nodes) {
      if (!n.handles) continue
      const ports = n.handles.map((h) => [h.id, h.x, h.y].join(':')).join('|')
      next.set(n.id, ports)
      if (previous.has(n.id) && previous.get(n.id) !== ports) changes.push(n.id)
    }
    oldPorts.current = next
    if (changes.length) refreshPorts(changes)
  }, [layout, refreshPorts])
  const panel = a?.panel
  const edges = useMemo(
    () =>
      routes.map((row) => {
        const { e, route } = row
        const receipt = trial?.jobs?.[e.from]
        const lit = played
          ? played.includes(e.from) && played[played.indexOf(e.from) + 1] === e.to
          : receipt?.to === e.to
        const observed = !!(lit && receipt && receipt.to === e.to && !played)
        const chosenExit = observed && e.ids.includes(receipt.key) ? receipt.key : ''
        const selected = panel?.kind === 'line' && panel.from === e.from && panel.to === e.to
        const tooltip =
          f.byJob[e.from].job.title +
          ' → ' +
          f.byJob[e.to].job.title +
          ' · ' +
          (chosenExit
            ? f.byJob[e.from].job.exits.find((x) => x.id === chosenExit)?.text || e.label
            : e.label) +
          (e.data.length ? ' · ' + e.data.join(', ') + (observed ? ' 연결' : ' 전달') : '')
        return {
          id: e.key,
          source: e.start,
          target: e.end,
          sourceHandle: e.branch || layout.byKey[e.start].outgoing.length > 1 ? e.key : 'new',
          targetHandle: 'in~' + e.key,
          type: 'line100',
          focusable: true,
          selectable: false,
          reconnectable: can && !overview && !e.folded ? 'target' : false,
          ariaLabel: tooltip,
          data: {
            ...row,
            overview,
            lit,
            can,
            tooltip,
            chosenExit,
            observed,
            selected,
            active: focus === e.from || focus === e.to,
            dim: !!played && !lit,
          },
        }
      }),
    [routes, trial?.jobs, played, panel, f.byJob, can, layout, overview, focus],
  )
  useEffect(() => {
    function cancel(ev) {
      if (ev.key !== 'Escape') return
      if (connection.current) {
        connection.current = null
        a?.setDragging('')
      }
      if (dragRef.current) {
        dragRef.current = null
        transient(EMPTY)
        showGuides([])
        beforeClick.current = Date.now()
      }
    }
    if (!can) return
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [can, a?.setDragging])
  function beginDrag(ev, n) {
    const b = view.current.visible[n.id] || layout.blocks.find((x) => x.id === n.id)
    if (!b) return
    const keys = a.multi && a.selected.includes(n.id) ? a.selected : view.current.members[n.id]
    dragRef.current = {
      keys,
      point: client(ev),
      z: rf.getZoom(),
      origin: { x: b.x, y: b.y },
      rects: view.current.rects,
    }
    intention.current = 'manual'
  }
  function moveDrag(ev, n, finish = false) {
    const d = dragRef.current
    if (!d) return
    const offset = { x: n.position.x - d.origin.x, y: n.position.y - d.origin.y }
    const { delta, guides } = ev.altKey
      ? { delta: offset, guides: [] }
      : align100(d.rects, d.keys, offset, d.z)
    showGuides(finish ? [] : guides)
    if (finish) {
      dragRef.current = null
      transient(EMPTY)
      view.current = { ...view.current, rects: d.rects }
      a.move(delta, d.keys)
      beforeClick.current = Date.now()
      return
    }
    transient(
      Object.fromEntries(
        d.keys.map((k) => [k, { x: d.rects[k].x + delta.x, y: d.rects[k].y + delta.y }]),
      ),
    )
  }
  function spec(from, h = 'new') {
    const e = layout.shown.find((x) => x.key === h)
    return e ? { from: e.from, ids: e.ids, to: e.to } : { from, ids: [], to: '' }
  }
  function send(to) {
    const value = connection.current
    if (!value || !can) return
    connection.current = null
    a.setDragging('')
    if (to && f.byJob[to]) {
      beforeClick.current = Date.now()
      a.connect(value, to)
    }
  }
  function finishConnect(ev) {
    if (!can || !connection.current) return
    const c = client(ev)
    const point = document.elementFromPoint(c.x, c.y)
    const drop = point?.closest('[data-key100]')
    const pending = connection.current
    if (drop && drop.dataset.key100 !== pending.from) return send(drop.dataset.key100)
    a.setDragging('')
    connection.current = null
    // An edge retarget or an aborted gesture can never create a node.
    if (
      pending.reconnect ||
      !pending.create ||
      !pending.start ||
      drop ||
      !['mouseup', 'pointerup', 'touchend'].includes(ev.type) ||
      Math.hypot(c.x - pending.start.x, c.y - pending.start.y) < 40 ||
      !point?.closest('.react-flow__pane') ||
      !box.current?.contains(point) ||
      point?.closest('.react-flow__node,.react-flow__edge,.edgeChip100')
    )
      return
    const pos = rf.screenToFlowPosition(c)
    beforeClick.current = Date.now()
    intention.current = 'manual'
    a.more(pending.from, undefined, { x: pos.x - insertWidth / 2, y: pos.y - 32 })
  }
  function insert(ev) {
    if (!can || !ev.target.closest('.react-flow__pane')) return
    const { x, y } = rf.screenToFlowPosition(client(ev))
    intention.current = 'manual'
    a.add({ x: x - insertWidth / 2, y: y - 38 })
  }
  const n = f.jobs.length
  // Keep help in the status bar. A floating bubble can obscure the last job's connection handle.
  const guidance =
    !can || !n
      ? ''
      : a.dragging
        ? connection.current?.create
          ? '카드에 놓아 연결 · 빈 곳에 놓아 작업 추가'
          : '연결할 작업에 놓으세요'
        : !shared && n < 3 && !a.pending && !a.multi && !flow.rename
          ? '카드는 끌어 이동 · 아래 점에서 선 연결'
          : ''
  function toggleList() {
    if (n > 24) measure({})
    setExpand((v) => !v)
  }
  return (
    <Frame
      toolbar={
        !shared && (
          <Toolbar tracker={j?.i || 0} openList={expand} toggleList={toggleList} highlight={jump} />
        )
      }
      box={box}
      keptCount={n}
      canvasWidth={canvasWidth}
      expand={expand}
      tools100={
        <>
          {(!shared || a?.pending || a?.multi) && <Tools100 />}
          {!shared &&
            !!n &&
            a?.editable &&
            !a.pending &&
            !a.multi &&
            (flow.narrow || !flow.rail || flow.wide) && (
              <div className="barEntry102 inputHost102">
                <Insert101 mode="bar" />
              </div>
            )}
        </>
      }
      bar100={
        <Rail100
          expand={expand}
          toggleList={toggleList}
          flipLayout={() => {
            camera.current = {
              key: graphKey,
              focus,
              expand,
              mode: intention.current,
              position: rf.getViewport(),
              width: canvasWidth,
              height: canvasHeight,
            }
            flipLayout()
          }}
          guidance={guidance}
          zoom={zoomed}
          home={() => home(false, true)}
          fit={() => home(true, true)}
          change={(z) => {
            intention.current = 'manual'
            rf.zoomTo(z, { duration: speed() })
          }}
        />
      }
    >
      <div
        className={
          'canvas79 free100 ' +
          (cardFlow ? 'cardFlow114 ' : '') +
          (long ? 'long100 ' : '') +
          (can ? 'builder100 ' : 'viewer100 ') +
          (overview ? 'compactView100 ' : '') +
          (a?.pending || a?.dragging ? 'connecting100 ' : '') +
          (a?.multi ? 'multiple100 ' : '')
        }
        ref={box}
        onPointerDownCapture={(ev) => {
          pointing.current = ev.target
          requestAnimationFrame(() => {
            pointing.current = null
          })
        }}
        onFocusCapture={(ev) => {
          // Native focus can temporarily scroll overflow-hidden ancestors before
          // React Flow restores them. Decide from the graph coordinates instead.
          if (
            pointing.current &&
            ev.target.contains(pointing.current) &&
            !ev.target.matches(':focus-visible')
          )
            return
          const card = ev.target.closest('[data-key100]')
          const group = ev.target.closest('[data-uid100]')
          const key = card?.dataset.key100 || groups.find((g) => g.id === group?.dataset.uid100)?.keys[0]
          if (key) locate(key, true, false)
          else if (ev.target.closest('.edgeChip100')) {
            const hit = ev.target.getBoundingClientRect(),
              frame = box.current.getBoundingClientRect()
            if (
              hit.x < frame.x ||
              hit.y < frame.y ||
              hit.right > frame.right ||
              hit.bottom > frame.bottom
            ) {
              const vp = rf.getViewport()
              intention.current = 'manual'
              rf.setViewport({
                ...vp,
                x: vp.x + frame.x + frame.width / 2 - hit.x - hit.width / 2,
                y: vp.y + frame.y + frame.height / 2 - hit.y - hit.height / 2,
              })
            }
          }
        }}
        tabIndex={0}
        role="region"
        aria-label="단계와 작업"
        style={{
          '--tap100':
            (overview ? 23 : Math.min(34, Math.ceil((zoomed >= 1 ? 25 : 26.2) / zoomed))) + 'px',
        }}
        onDoubleClick={insert}
        onDragOver={(e) => {
          if (can && e.dataTransfer.types.includes('application/ees-work')) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }
        }}
        onDrop={(e) => {
          if (!can || !e.dataTransfer.getData('application/ees-work')) return
          e.preventDefault()
          intention.current = 'manual'
          const { x, y } = rf.screenToFlowPosition(client(e))
          a.add({ x: x - insertWidth / 2, y: y - 38 })
        }}
        onKeyDown={(e) => {
          if (
            !willDrag ||
            !focus ||
            !e.target.closest('.react-flow__node-task100') ||
            e.target.closest('input,textarea,select')
          )
            return
          const d = { ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] }[e.key]
          if (d) {
            e.preventDefault()
            e.stopPropagation()
            const s = e.shiftKey ? 48 : 8
            a.move(
              { x: d[0] * s, y: d[1] * s },
              a.multi ? a.selected : [e.target.closest('[data-key100]').dataset.key100],
            )
          }
        }}
      >
        {overview && <span className="overviewHint100">작업을 누르면 확대</span>}
        <div className="mapInner79 hasRoutes97 lanes98 stageFree100" data-columns={layout.count}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodes100}
            edgeTypes={edges100}
            onInit={() => init(true)}
            minZoom={0.18}
            maxZoom={2}
            nodesDraggable={willDrag}
            elementsSelectable={false}
            nodesConnectable={can}
            panOnDrag
            panOnScroll
            panOnScrollMode={PanOnScrollMode.Free}
            panOnScrollSpeed={0.9}
            zoomOnScroll={false}
            zoomOnPinch
            zoomOnDoubleClick={false}
            zoomActivationKeyCode={['Meta', 'Control']}
            onNodesChange={handleSizes}
            deleteKeyCode={null}
            selectionKeyCode={null}
            multiSelectionKeyCode={null}
            snapToGrid
            snapGrid={[8, 8]}
            nodeDragThreshold={4}
            connectOnClick={false}
            connectionRadius={28}
            connectionLineType={ConnectionLineType.SmoothStep}
            connectionLineStyle={{ stroke: 'var(--blue97)', strokeWidth: 2.2, strokeDasharray: '5 4' }}
            onMoveStart={(ev) => {
              if (ev) {
                intention.current = 'manual'
                if (underway) runUnit.followProgress.current = false
              }
            }}
            onMoveEnd={(ev, v) => {
              displayZoom(v.zoom)
              setZoom(v.zoom)
            }}
            onNodeDragStart={beginDrag}
            onNodeDrag={(ev, n) => moveDrag(ev, n, false)}
            onNodeDragStop={(ev, n) => moveDrag(ev, n, true)}
            onPaneClick={(ev) => {
              if (Date.now() - beforeClick.current < 220) return
              if (a?.pending || a?.multi) a.dismiss()
              else if (a?.panel && !a.check()) a.dismiss()
              else flow.graph116?.summary()
            }}
            onConnectStart={(ev, params) => {
              if (!can || params.handleType !== 'source' || connection.current?.reconnect) return
              const key = params.nodeId
              const create = f.byJob[key]?.job.route.mode === 'end' && !a.multi && !flow.rename
              connection.current = { ...spec(key, params.handleId), start: client(ev), create }
              a.setDragging(params.nodeId)
            }}
            onConnect={(c) => send(c.target)}
            onConnectEnd={finishConnect}
            edgesReconnectable={can}
            reconnectRadius={10}
            onReconnectStart={(ev, edge) => {
              if (!can) return
              connection.current = { ...spec(edge.source, edge.id), reconnect: true }
              a.setDragging(edge.source)
            }}
            onReconnect={(old, c) => send(c.target)}
            onReconnectEnd={finishConnect}
            onEdgeClick={(ev, edge) => {
              if (!can || edge.data.e.folded) return
              a.open('line', spec(edge.source, edge.id))
            }}
            proOptions={{ hideAttribution: false }}
            attributionPosition="bottom-right"
            onlyRenderVisibleElements={false}
            ariaLabelConfig={{
              'node.a11yDescription.default': '작업을 선택하려면 Enter 또는 스페이스바를 누르세요.',
              'node.a11yDescription.keyboardDisabled': '작업은 왼쪽 목록에서도 선택할 수 있습니다.',
              'edge.a11yDescription.default': '연결선의 조건을 확인하려면 Enter 키를 누르세요.',
              'controls.ariaLabel': '캔버스 조작',
              'minimap.ariaLabel': '전체 지도',
              'edge.ariaLabel': '연결',
            }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={shared ? 20 : 16}
              size={shared ? 1.8 : 1.05}
              color={shared ? '#c7d8fa' : 'var(--grid97)'}
            />
            {!!guides.length && (
              <ViewportPortal>
                {guides.map((g) => (
                  <span key={g.axis} className="alignGuide100" aria-hidden="true" style={g.style} />
                ))}
              </ViewportPortal>
            )}
          </ReactFlow>
        </div>
        {!n && a?.editable && <Empty100 />}
      </div>
    </Frame>
  )
}
export function FreeCanvas100(props) {
  const camera = useRef(null)
  const flow = useFlow()
  const [local, localMode] = useState(
    () => !!flow.publishedView?.proc.data_flow || document.documentElement.dataset.layout101 !== 'sheet',
  )
  const { free: a, cardMode: free = local, setCardMode: active = localMode } = flow
  const toggle = () => {
    if (!a?.check()) {
      a?.dismiss()
      document.documentElement.dataset.layout101 = free ? 'sheet' : 'free'
      active((s) => !s)
    }
  }
  return (
    <ReactFlowProvider>
      {free ? (
        <View100 {...props} camera={camera} flipLayout={toggle} />
      ) : (
        <Sheet101 {...props} Controls={Tools100} flipLayout={toggle} />
      )}
    </ReactFlowProvider>
  )
}
