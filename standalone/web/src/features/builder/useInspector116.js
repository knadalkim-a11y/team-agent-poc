import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const storageKey = 'ees.workflow.inspector.116'
function preference() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey))
    return {
      collapsed: value?.collapsed === true,
      width: Number.isFinite(value?.width) ? value.width : 0,
    }
  } catch {
    return { collapsed: false, width: 0 }
  }
}

// Persist geometry only. Never persist selections, work definitions or result data here.
export function useInspector116(selected, visible) {
  const [settings, setSettings] = useState(preference)
  const [vw, measure] = useState(window.innerWidth)
  const [overlay, show] = useState(false)
  const [full, expand] = useState(false)
  const [target, set] = useState({})
  const body = useRef(null),
    point = useRef(null),
    previous = useRef(null)
  const small = vw <= 900,
    open = visible && (small ? overlay : !settings.collapsed)
  const max = Math.max(
    298,
    Math.min(800, vw - (vw > 1230 ? 68 + Math.max(184, Math.min(224, vw * 0.146)) : 0) - 521),
  )
  const clamp = (n) => Math.round(Math.max(298, Math.min(max, n)))
  const width = clamp(settings.width || Math.max(322, Math.min(390, vw * 0.253)))
  const detail = target.key === selected && target.kind ? target : { kind: 'task', key: selected }
  const update = (part) => setSettings((s) => ({ ...s, ...part }))
  const reveal = () => {
    if (small) show(true)
    else if (settings.collapsed) update({ collapsed: false })
  }
  const close = () => {
    expand(false)
    if (small) show(false)
    else update({ collapsed: true })
    requestAnimationFrame(() => {
      if (previous.current?.isConnected) previous.current.focus({ preventScroll: true })
    })
  }
  const select = (next, display = true) => {
    if (!document.activeElement?.closest('.inspector116')) previous.current = document.activeElement
    set(next)
    if (display) reveal()
  }
  const summary = () => select({ kind: 'summary', key: selected })
  useEffect(() => {
    const onResize = () => {
      measure(window.innerWidth)
      if (window.innerWidth > 900) show(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useEffect(() => {
    if (!open) expand(false)
    else if (full || small) body.current?.closest('aside')?.querySelector('header button')?.focus()
  }, [full, small, open])
  useEffect(() => {
    if (!point.current)
      try {
        localStorage.setItem(storageKey, JSON.stringify(settings))
      } catch {
        /* Storage is optional. */
      }
  }, [settings])
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [target, selected])
  const adjust = (e) => {
    if (point.current) update({ width: clamp(point.current.width + point.current.x - e.clientX) })
  }
  const resize = {
    role: 'separator',
    'aria-orientation': 'vertical',
    tabIndex: 0,
    'aria-label': '상세 패널 너비',
    'aria-valuenow': width,
    'aria-valuemin': 298,
    'aria-valuemax': Math.round(max),
    onPointerDown: (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      point.current = { width, x: e.clientX }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: adjust,
    onLostPointerCapture: () => {
      point.current = null
      update({})
    },
    onDoubleClick: () => update({ width: 0 }),
    onKeyDown: (e) => {
      if (e.key === 'Home') update({ width: 0 })
      else if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        update({ width: clamp(width + (e.key === 'ArrowLeft' ? 24 : -24)) })
      }
    },
  }
  return { detail, select, open, close, summary, full, expand, small, width, vw, body, resize, reveal }
}
