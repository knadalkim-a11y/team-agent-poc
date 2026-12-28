import { bounds } from './geometry100.js'

// Keep snap distance constant in screen pixels, independently of canvas zoom.
// Move the selected set as one object. Alignment never changes execution order.
export function align100(boxes, keys, offset, zoom = 1) {
  const selected = new Set(keys)
  const group = bounds(keys.map((key) => boxes[key]).filter(Boolean))
  const moving = { ...group, x: group.x + offset.x, y: group.y + offset.y }
  const threshold = Math.min(18, 7 / Math.max(0.2, zoom))
  const guides = []
  const delta = { ...offset }
  for (const axis of ['x', 'y']) {
    const horizontal = axis === 'y'
    const span = horizontal ? 'h' : 'w'
    const other = horizontal ? 'x' : 'y'
    const length = horizontal ? 'w' : 'h'
    let best = null
    for (const [key, box] of Object.entries(boxes)) {
      if (selected.has(key)) continue
      // Don't snap a card onto another one at the same height or in the same column.
      if (
        moving[other] < box[other] + box[length] + 12 &&
        moving[other] + moving[length] + 12 > box[other]
      )
        continue
      for (const t of horizontal ? [0, 0.5, 1] : [0.5, 0, 1]) {
        const value = box[axis] + t * box[span]
        const diff = value - (moving[axis] + t * moving[span])
        if (Math.abs(diff) > threshold) continue
        const distance = Math.abs(box[other] - moving[other])
        const score = Math.abs(diff) + Math.min(1, distance / 5000)
        if (!best || best.score > score) best = { value, diff, score, box }
      }
    }
    if (!best) continue
    const a = Math.min(best.box[other], moving[other]) - 12
    const b = Math.max(best.box[other] + best.box[length], moving[other] + moving[length]) + 12
    delta[axis] += best.diff
    guides.push({
      axis,
      style: horizontal
        ? { left: a, top: best.value, width: b - a, borderTop: '1.5px dashed currentColor' }
        : { top: a, left: best.value, height: b - a, borderLeft: '1.5px dashed currentColor' },
    })
  }
  return { delta, guides }
}
