import { useLayoutEffect, useRef } from 'react'

// DOM geometry and stable IDs only. No procedure contents, parameters or results persist here.
const memories = new Map()
export function clearContinuity() {
  memories.clear()
}
export const canvasKey = (id, version) => (id ? JSON.stringify([id, version ?? null]) : '')
export const recallPosition = (key) => (key ? memories.get(key) : null)
// Stage containers are stacked in document order, even when the tasks inside
// them form parallel branches. Locate the first candidate without measuring
// every earlier task or forcing distant stages to render their contents.
function stageAt(stages, y, includeEdge = false) {
  let low = 0
  let high = stages.length
  while (low < high) {
    const mid = (low + high) >>> 1
    const bottom = stages[mid].getBoundingClientRect().bottom
    if (bottom > y || (includeEdge && bottom === y)) high = mid
    else low = mid + 1
  }
  return low
}

function visibleJobs(box, bounds) {
  if (box.scrollTop <= box.clientHeight) return box.querySelectorAll('[data-target]')
  const stages = box.querySelectorAll('[data-stage92]')
  if (stages.length <= 8) return box.querySelectorAll('[data-target]')
  const jobs = []
  for (let i = stageAt(stages, bounds.top + 18, true); i < stages.length; i++) {
    if (stages[i].getBoundingClientRect().top > bounds.bottom - 24) break
    jobs.push(...stages[i].querySelectorAll('[data-target]'))
  }
  return jobs
}

function capture(box, key, mode) {
  if (!key || !box?.isConnected || !box.clientHeight) return
  const bounds = box.getBoundingClientRect()
  const jobs = visibleJobs(box, bounds)
  let first, selected
  for (const el of jobs) {
    const rect = el.getBoundingClientRect()
    if (rect.bottom < bounds.top + 18) continue
    if (rect.top > bounds.bottom - 24) break
    const item = { job: el.dataset.target, offset: rect.top - bounds.top }
    if (!first) first = item
    if (el.classList.contains('chosen79')) selected = item
  }
  if (!first) return
  if (memories.size >= 30 && !memories.has(key)) memories.delete(memories.keys().next().value)
  memories.set(key, {
    ...(selected || first),
    mode,
    top: box.scrollTop,
    zoom: Number(box.querySelector('.map79')?.style.zoom) || 1,
  })
}
export function recalledJob(proc, job) {
  const key = canvasKey(proc?.id, proc?.version)
  const surface = document.querySelector('.book .canvas79')
  // A freely positioned graph has no reliable DOM reading order. Carry the
  // explicit selection across modes even if the card was panned off screen.
  if (surface?.classList?.contains('free100')) {
    const selected = surface.querySelector('.chosen79[data-target]')?.dataset.target
    if (selected && proc?.byId.has(selected)) return selected
    return job?.id && proc?.byId.has(job.id) ? job.id : proc?.jobs[0]?.id
  }
  capture(surface, key, 'read')
  const id = recallPosition(key)?.job
  return (id && proc?.byId.has(id) ? id : job?.id) || proc?.jobs[0]?.id
}
export function useContinuity(box, key, mode, zoom) {
  const initial = useRef(recallPosition(key))
  const used = useRef(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!key || !el) return
    const old = initial.current
    let frame
    if (!used.current && old && old.mode !== mode) {
      used.current = true
      const restore = () => {
        if (!el.isConnected) return
        const target = [...el.querySelectorAll('[data-target]')].find((x) => x.dataset.target === old.job)
        if (!target) return
        if (old.top < 2) {
          el.scrollTop = 0
          return
        }
        const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top
        const offset = Math.min(el.clientHeight - 55, Math.max(-12, old.offset))
        el.scrollTop += top - offset
      }
      restore()
      frame = requestAnimationFrame(restore)
    }
    const remember = () => capture(el, key, mode)
    el.addEventListener('scroll', remember, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      remember()
      el.removeEventListener('scroll', remember)
    }
  }, [key, mode, zoom])
}

// Track the top visible stage without changing the operator's selection or opening a run.
export function useStageTracking(box, count, change, enabled) {
  useLayoutEffect(() => {
    const area = box.current
    if (!area || !enabled || count < 6) return
    let frame
    const measure = () => {
      // A drag can reorder the stages without changing the stage count.
      const stages = area.querySelectorAll('[data-stage92]')
      const rect = area.getBoundingClientRect()
      const line = rect.top + Math.min(96, rect.height * 0.22)
      const index =
        area.scrollTop + area.clientHeight >= area.scrollHeight - 1
          ? stages.length - 1
          : stageAt(stages, line)
      if (index >= 0 && index < stages.length) change(index)
    }
    const scroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    area.addEventListener('scroll', scroll, { passive: true })
    const watcher = new ResizeObserver(scroll)
    watcher.observe(area)
    if (area.firstElementChild) watcher.observe(area.firstElementChild)
    return () => {
      area.removeEventListener('scroll', scroll)
      cancelAnimationFrame(frame)
      watcher.disconnect()
    }
  }, [box, count, change, enabled])
}
