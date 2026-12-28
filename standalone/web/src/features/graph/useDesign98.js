import { useState, useMemo, useRef, useEffect, useLayoutEffect } from 'react'
import {
  positions,
  slotKey,
  slotFor,
  describe,
  wireTo,
  moveOrRemove,
  movable,
  addAfterStage,
  duplicateJob,
  slideAlong,
} from '../../domain/graph/edit98.js'
import { simulatePath, changesBetween, suggestPath } from '../../domain/graph/sim98.js'

export function attempt(fn) {
  try {
    return fn()
  } catch (err) {
    return { error: err.message }
  }
}
export function useDesign98(flow, board) {
  const { def, p, f, choose, guard, change, request, trial, supported, locked, readingView } = flow
  const enabled = !!(supported && !trial && !locked && !readingView)
  const [view, pane] = useState(null),
    [error, report] = useState(''),
    [drag, setDrag] = useState(null)
  const [staged, setStaged] = useState(false)
  const [values, assume] = useState({})
  const [baseline, remember] = useState(p)
  const [last, stamp] = useState(null)
  const [note, msg] = useState('')
  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => msg(''), 4600)
    return () => clearTimeout(id)
  }, [note])
  const cancelDrag = useRef(null)
  const after = useMemo(
    () => (view?.mode === 'preview' ? simulatePath(p, values) : null),
    [view?.mode, p, values],
  )
  const before = useMemo(() => (after ? simulatePath(baseline, values) : null), [after, baseline, values])
  const picks = useMemo(() => positions(f), [f])
  const mode = enabled && !flow.popup ? view?.mode : ''
  // Pointer and click/keyboard operations use the very same topology and checks.
  const choosing = !!drag?.tap
  const choices99 = useMemo(() => {
    if (!drag) return []
    const spec = drag
    const check = spec.type === 'wire' ? [...f.jobs.map((x) => ({ to: x.job.id })), { to: '' }] : picks
    return check.map((slot) => {
      const key = spec.type === 'wire' ? slot.to : slotKey(slot)
      const current = spec.type === 'wire' && slot.to === spec.slot.to
      const outcome = movePlan(spec, slot)
      return {
        key,
        slot,
        current,
        valid: !outcome?.error,
        error: outcome?.error,
        review: !!(outcome?.warnings?.length || outcome?.orphan?.length),
      }
    })
  }, [drag?.type, drag?.key, drag?.slot, def, p, f, picks])
  function cancel99() {
    cancelDrag.current?.()
    setDrag(null)
    report('')
  }
  function arm99(spec) {
    if (!enabled || checkForm()) return
    if (drag) {
      cancel99()
      return
    }
    flow.setWire(null)
    flow.pop(null)
    pane(null)
    report('')
    msg('')
    const from = spec.key || spec.slot.from
    setDrag({ ...spec, from, tap: true })
  }
  function place99(dest) {
    if (!drag || !dest) return
    if (!dest.valid) return report(dest.error || '다른 위치를 선택하세요.')
    const spec = drag
    cancel99()
    if (spec.type === 'wire') connect(spec.slot, dest.slot.to)
    else run(movePlan(spec, dest.slot), '작업을 옮기고 앞뒤를 다시 연결했어요.', 'main', { stay: true })
  }
  function onPick99(e) {
    if (!drag?.tap) return false
    const action = e.target.closest('[data-choice99]')
    if (
      e.target.closest('.grip98,.port99') &&
      !e.target.closest('.shifting99 .port99[data-dest99="ready"]')
    ) {
      e.stopPropagation()
      e.preventDefault()
      cancel99()
      return true
    }
    const isWire = drag.type === 'wire'
    const hit = e.target.closest(isWire ? '[data-target],[data-stop98]' : '[data-slot98]')
    if (!action && !hit && !e.target.closest('.lanes98, .canvas79')) {
      if (!e.target.closest('.act98,.mapBar79,.cue99')) cancel99()
      return false
    }
    e.stopPropagation()
    e.preventDefault()
    if (!action && !hit) {
      cancel99()
      return true
    }
    const key = action ? action.dataset.choice99 : isWire ? hit.dataset.target || '' : hit.dataset.slot98
    const dest = choices99.find((x) => x.key === key)
    if (dest) place99(dest)
    else report(isWire ? '아래에 표시된 작업을 선택하세요.' : '강조된 위치를 선택하세요.')
    return true
  }
  useEffect(() => {
    if (!choosing) return
    const exit = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        cancel99()
      }
    }
    window.addEventListener('keydown', exit, true)
    return () => window.removeEventListener('keydown', exit, true)
  }, [choosing])
  function close() {
    setDrag(null)
    pane(null)
    report('')
    setStaged(false)
  }
  function checkForm() {
    if (!staged || !mode) return false
    flow.focusMap(false)
    flow.openPanel(true)
    report('아직 적용하지 않은 내용이 있어요. 먼저 아래 버튼으로 적용하거나 취소해 주세요.')
    return true
  }
  useLayoutEffect(() => {
    close()
    cancelDrag.current?.()
  }, [def, !!trial, readingView, locked])
  useEffect(() => () => cancelDrag.current?.(), [])
  function show(mode, data = {}) {
    if (!enabled) return
    guard(() => {
      flow.setWire(null)
      flow.pop(null)
      flow.focusMap(false)
      flow.openPanel(true)
      const key = data.from || data.to
      if (mode !== 'preview' && f.byJob[key] && flow.j?.job.id !== key) choose(key, '', 'main')
      report('')
      setStaged(false)
      pane({ mode, data })
    })
  }
  function run(changePlan, notice = '변경 내용을 반영했어요.', page = 'main', opts = {}) {
    if (!enabled) return false
    const result = typeof changePlan === 'function' ? attempt(changePlan) : changePlan
    if (!result?.draft) {
      const msg = result?.error || '연결을 확인하세요.'
      if (view) report(msg)
      else request.setError(msg)
      return false
    }
    guard(() => {
      change((d) => {
        Object.assign(d, result.draft)
        return result.focus
      }, true)
      flow.setWire(null)
      flow.pop(null)
      close()
      if (!opts.stay) flow.focusMap(false)
      if (!opts.stay) flow.openPanel(true)
      choose(result.focus, '', page)
      if (!opts.stay) flow.to((n) => n + 1)
      const issue = result.orphan?.[0]?.title
        ? result.orphan[0].title + ' 작업의 앞 경로를 연결해 주세요.'
        : result.warnings?.[0]?.message
      stamp({ kind: opts.kind || '', focus: result.focus, issue, prior: p })
      if (issue) request.setError(issue)
      else msg(notice)
    })
    return true
  }
  function connect(s, to) {
    const plan = attempt(() => wireTo(def, p, s, to))
    if (plan?.error) {
      request.setError(plan.error)
      return
    }
    if (plan.orphan?.length || plan.warnings?.length || s.ids.length > 1) {
      show('confirm', { from: s.from, slot: s, to })
      return
    }
    run(plan, '경로를 ' + (to ? describe(f, to) + '에 연결했어요.' : '여기서 종료하도록 변경했어요.'))
  }
  function next(stageId, from, src) {
    if (!enabled || src) return flow.addJob(stageId, from, src)
    const job = f.byJob[from || f.byStage[stageId]?.stage.jobs.at(-1)?.id]?.job
    if (!job) return flow.addJob(stageId, from, src)
    if (job.route.mode === 'branch') return show('routes', { from: job.id, add: true })
    show(
      'slot',
      slotFor(
        job,
        job.exits.filter((e) => e.id === 'ok'),
      ),
    )
  }
  function remove() {
    if (!enabled || !flow.j || flow.id !== flow.j.job.id) return flow.remove()
    show('remove', { from: flow.id })
  }
  function duplicate() {
    if (!enabled || !flow.j || flow.id !== flow.j.job.id) return flow.duplicate()
    if (flow.j.job.route.mode === 'branch') return show('duplicate', { from: flow.id })
    guard(() => run(() => duplicateJob(def, p, flow.id), '원래 경로에 복사본을 추가했어요.'))
  }
  function shift(delta) {
    if (!enabled || !flow.j || flow.activeApi) return flow.shift(delta)
    return run(() => slideAlong(def, p, f, flow.id, delta), '이 경로에서 작업 순서를 변경했어요.')
  }
  function relocate(key, sid, before) {
    if (!enabled || !sid || before) return flow.move(key, sid, before)
    const tail = f.byStage[sid]?.stage.jobs.at(-1)
    if (!tail || tail.route.mode === 'branch') return show('move', { from: key })
    const slot = slotFor(
      tail,
      tail.exits.filter((e) => e.id === 'ok'),
    )
    return run(() => moveOrRemove(def, p, key, slot, { parent: sid }), '단계를 옮기고 앞뒤를 연결했어요.')
  }
  function preview(key) {
    if (key) {
      const v = suggestPath(p, key)
      if (v) assume(v)
      else return report('이 작업까지 가는 조건을 찾지 못했어요. 연결과 입력을 확인하세요.')
    }
    show('preview', { target: key })
  }
  function movePlan(spec, zone) {
    if (!zone) return null
    return attempt(() =>
      spec.type === 'wire' ? wireTo(def, p, spec.slot, zone.to) : moveOrRemove(def, p, spec.key, zone),
    )
  }
  function gesture(spec) {
    return {
      onPointerDown(e) {
        if (e.button !== 0 || !e.isPrimary || !enabled || flow.wire || drag || cancelDrag.current) return
        if (checkForm()) return
        const boardEl = board.current,
          container = boardEl.querySelector('.canvas79'),
          box = boardEl.querySelector('.lanes98')
        if (!box || !container) return
        const source = e.currentTarget,
          px = e.clientX,
          py = e.clientY,
          pointer = e.pointerId
        let x = px,
          y = py,
          active = false,
          zone = null,
          candidate = null,
          hover = null,
          prior = '',
          frame = 0,
          done = false
        const kind = spec.type,
          from = spec.key || spec.slot.from
        const clear = () => {
          if (!hover) return
          hover.classList.remove('dropActive98', 'dropBad98')
          hover = null
        }
        const at = () => {
          const el = document.elementFromPoint(x, y)
          let hit = el?.closest(kind === 'wire' ? '[data-target],[data-stop98]' : '[data-slot98]')
          if (kind === 'task' && !hit && el?.closest('.canvas79')) {
            // Snap to a nearby visible handle, never through a job or a side panel.
            const candidates = !el.closest('[data-target]')
              ? [...box.querySelectorAll('.lineInsert98,.merge98,.tag98')]
              : []
            let best = 19
            for (const pin of candidates) {
              const a = pin.getBoundingClientRect()
              const delta = Math.hypot(
                Math.max(0, a.left - x, x - a.right),
                Math.max(0, a.top - y, y - a.bottom),
              )
              if (delta < best && a.width) {
                best = delta
                hit = pin.closest('[data-slot98]')
              }
            }
          }
          if (!hit || !boardEl.contains(hit)) return {}
          if (kind === 'wire') return { hit, slot: { to: hit.dataset.target || '' } }
          const slot = picks.find((s) => slotKey(s) === hit.dataset.slot98)
          return slot ? { hit, slot } : {}
        }
        const draw = () => {
          if (!active || done) return
          const { hit, slot } = at()
          const signature = slot ? (kind === 'wire' ? 'target' + slot.to : slotKey(slot)) : ''
          if (prior !== signature || hit !== hover) {
            clear()
            hover = hit
            prior = signature
            zone = slot
            candidate = movePlan(spec, slot)
            hover?.classList.add(candidate?.error ? 'dropBad98' : 'dropActive98')
          }
          const r = box.getBoundingClientRect(),
            s = source.getBoundingClientRect()
          const zoom = r.width / (parseFloat(getComputedStyle(box).width) || box.offsetWidth)
          const sx = (s.left + s.width * 0.5 - r.left) / zoom,
            sy = (s.top + s.height * 0.5 - r.top) / zoom
          const ex = (x - r.left) / zoom,
            ey = (y - r.top) / zoom
          const path =
            'M' +
            sx +
            ' ' +
            sy +
            ' C' +
            sx +
            ' ' +
            (ey + sy) / 2 +
            ' ' +
            ex +
            ' ' +
            (ey + sy) / 2 +
            ' ' +
            ex +
            ' ' +
            ey
          const pathNode = boardEl.querySelector('.dragWire98 path')
          pathNode?.setAttribute('d', path)
          if (!pathNode || lastSlot !== signature) {
            lastSlot = signature
            setDrag({ ...spec, from, zone, candidate, path })
          }
        }
        let lastSlot
        const loop = () => {
          if (done) return
          const r = container.getBoundingClientRect()
          const dist = (x, l, r) =>
            x < l + 36
              ? -Math.min(17, (l + 36 - x) * 0.55)
              : x > r - 36
                ? Math.min(17, (x - r + 36) * 0.55)
                : 0
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
            const dx = dist(x, r.left, r.right),
              dy = dist(y, r.top, r.bottom)
            if (dx || dy) {
              container.scrollBy(dx, dy)
              draw()
            }
          }
          frame = requestAnimationFrame(loop)
        }
        const move = (e) => {
          if (e.pointerId !== pointer) return
          x = e.clientX
          y = e.clientY
          if (!active && Math.hypot(px - x, py - y) < 5) return
          e.preventDefault()
          if (!active) {
            active = true
            if (source.isConnected)
              try {
                source.setPointerCapture(pointer)
              } catch {}
            boardEl.classList.add('moving98')
            frame = requestAnimationFrame(loop)
          }
          draw()
        }
        const swallow = (e) => {
          e.stopImmediatePropagation()
          e.preventDefault()
        }
        const cancel = () => {
          if (done) return
          done = true
          window.removeEventListener('pointermove', move, true)
          window.removeEventListener('pointerup', end, true)
          window.removeEventListener('pointercancel', cancel, true)
          window.removeEventListener('keydown', esc, true)
          window.removeEventListener('blur', cancel)
          cancelAnimationFrame(frame)
          boardEl.classList.remove('moving98')
          if (active) {
            window.addEventListener('click', swallow, { once: true, capture: true })
            setTimeout(() => window.removeEventListener('click', swallow, true), 0)
            if (source.hasPointerCapture(pointer)) source.releasePointerCapture(pointer)
            clear()
            setDrag(null)
          }
          cancelDrag.current = null
        }
        const end = (e) => {
          if (e.pointerId !== pointer) return
          if (active) {
            x = e.clientX
            y = e.clientY
            draw()
            e.preventDefault()
          }
          cancel()
          if (!active) return
          if (!zone)
            return request.setNotice(
              '변경하지 않았어요. ' +
                (kind === 'wire' ? '뒤의 작업이나 종료에 놓으세요.' : '연결선 또는 +에 놓으세요.'),
            )
          if (candidate.error) return request.setError(candidate.error)
          if (kind === 'wire') connect(spec.slot, zone.to)
          else run(candidate, '작업을 옮기고 앞뒤를 다시 연결했어요.', 'main', { stay: true })
        }
        const esc = (e) => {
          if (e.key === 'Escape') {
            swallow(e)
            cancel()
          }
        }
        cancelDrag.current = cancel
        window.addEventListener('pointermove', move, { capture: true, passive: false })
        window.addEventListener('pointerup', end, true)
        window.addEventListener('pointercancel', cancel, true)
        window.addEventListener('blur', cancel)
        window.addEventListener('keydown', esc, true)
      },
      onDragStart: (e) => e.preventDefault(),
    }
  }
  const selectedSlot = mode === 'slot' ? view.data : mode === 'confirm' ? view.data.slot : undefined
  return {
    note,
    msg,
    shift,
    relocate,
    mode,
    data: view?.data,
    enabled,
    show,
    close,
    report,
    error,
    drag,
    gesture,
    arm99,
    onPick99,
    cancel99,
    place99,
    choices99,
    selectedSlot,
    staged,
    setStaged,
    checkForm,
    view: mode,
    run,
    connect,
    next,
    remove,
    duplicate,
    caseTrace: mode === 'preview' ? after : null,
    values,
    assume,
    last,
    preview,
    before,
    baseline,
    changes: after ? changesBetween(before, after) : null,
    remember: () => remember(p),
    picks,
    stage: (after) =>
      guard(() =>
        run(() => addAfterStage(def, p, after), '단계를 추가했어요. 이름과 첫 작업을 입력하세요.'),
      ),
  }
}
