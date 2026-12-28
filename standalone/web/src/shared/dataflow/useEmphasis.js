import { useLayoutEffect, useRef } from 'react'

// Paint only the newest *confirmed* path. A paint has no completion action,
// timeout for the workflow, or means to advance the business state.
export function useEmphasis(container, unit) {
  const pulse = unit?.playbackPulse.current
  const recorded = useRef(null)
  const run = unit?.display?.run
  useLayoutEffect(() => {
    if (!pulse || pulse.run !== run || pulse.cancel || recorded.current === pulse) return
    recorded.current = pulse
    const region = container.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (
      !region ||
      reduced.matches ||
      document.hidden ||
      pulse.hidden ||
      performance.now() - pulse.at > 600
    )
      return
    const effects = []
    let overlay
    const release = () => {
      for (const effect of effects) effect.cancel()
      overlay?.remove()
    }
    try {
      const receipt = run.path.receipts.at(-1)
      const fresh = pulse.from < run.path.receipts.length
      const cards = new Map(
        Array.from(region.querySelectorAll('.card80[data-target]'), (n) => [n.dataset.target, n]),
      )
      const source = fresh && cards.get(receipt.job_id)
      const target = cards.get(run.path.current)
      const next = target || source
      if (!next || !next.animate) return
      // A fast burst settles as one highlight, with no replay queue.
      const stamp = next.querySelector('.mark84') || next.querySelector('.nodeHeader79')
      if (stamp)
        effects.push(
          stamp.animate(
            [
              { backgroundColor: 'color-mix(in srgb, currentColor 18%, transparent)' },
              { backgroundColor: 'transparent' },
            ],
            { duration: pulse.fast ? 190 : 320, easing: 'ease-out' },
          ),
        )
      if (fresh && !pulse.fast && !receipt.incomplete && !receipt.outside84 && receipt.via !== 'api') {
        const matches = source?.querySelectorAll('.innerWire91 [data-set]') || []
        for (const link of matches) {
          effects.push(
            link.animate([{ backgroundColor: 'var(--okWash93)' }, { backgroundColor: 'transparent' }], {
              duration: 330,
              easing: 'ease-out',
            }),
          )
          const down = link.querySelector('svg')
          if (down)
            effects.push(
              down.animate(
                [
                  { transform: 'translateY(-4px)' },
                  { transform: 'translateY(2px)' },
                  { transform: 'none' },
                ],
                { duration: 300, easing: 'ease-out' },
              ),
            )
        }
        const from = source,
          dest = cards.get(receipt.to)
        if (from && dest && unit.marks.get(receipt.job_id)?.receipt === receipt) {
          const board = region.querySelector('.mapInner79')
          // A grouped fork uses its own measured port geometry, including bypasses.
          // Reuse that same path for movement so it cannot cut across a skipped task.
          const route = Array.from(
            board.querySelectorAll('.connections97 .pulse97,.wires98 .pulse98'),
          ).find((el) => el.dataset.lineFrom === receipt.job_id && el.dataset.lineTo === receipt.to)
          if (route) {
            const color =
              receipt.via === 'fail' || receipt.via === 'empty' ? 'var(--pause93)' : 'var(--ok93)'
            effects.push(
              route.animate(
                [
                  { strokeDashoffset: 0.12, stroke: color, opacity: 0 },
                  { stroke: color, opacity: 1, offset: 0.14 },
                  { stroke: color, opacity: 1, offset: 0.8 },
                  { strokeDashoffset: -1, stroke: color, opacity: 0 },
                ],
                { duration: 335, easing: 'cubic-bezier(.27,.12,.25,1)' },
              ),
            )
          } else {
            const rect = board.getBoundingClientRect()
            const scale = rect.width / Math.max(1, board.offsetWidth)
            const point = (el) => {
              const b = el.getBoundingClientRect()
              return {
                x: (b.left + b.width / 2 - rect.x) / scale,
                top: (b.top - rect.y) / scale,
                bottom: (b.bottom - rect.y) / scale,
              }
            }
            const a = point(from),
              b = point(dest)
            const start = from.closest('.branchCol81')
            const end = dest.closest('.branchCol81')
            const junction =
              end && !start ? point(end).top + 1 : start && !end ? point(start).bottom - 1 : null
            const y = junction || (a.bottom + b.top) / 2
            const stack = region.closest('.unified92').dataset.layout92 === 'stack'
            // Don't draw diagonals through unrelated tasks, e.g. a jump over collapsed lanes.
            if (
              b.top > a.bottom + 3 &&
              ((!stack && junction && y >= a.bottom && y <= b.top) ||
                (Math.abs(a.x - b.x) < 4 && b.top - a.bottom < 210))
            ) {
              const NS = 'http://www.w3.org/2000/svg'
              const path = document.createElementNS(NS, 'path')
              overlay = document.createElementNS(NS, 'svg')
              overlay.setAttribute('class', 'travel93')
              overlay.setAttribute('aria-hidden', 'true')
              overlay.setAttribute('width', '100%')
              overlay.setAttribute('height', '100%')
              const color =
                receipt.via === 'fail' || receipt.via === 'empty' ? 'var(--pause93)' : 'var(--ok93)'
              path.setAttribute('stroke', color)
              path.setAttribute('pathLength', '1')
              path.setAttribute('d', 'M' + a.x + ' ' + a.bottom + ' V' + y + ' H' + b.x + ' V' + b.top)
              overlay.append(path)
              board.append(overlay)
              const beam = path.animate(
                [
                  { strokeDashoffset: 0.12, opacity: 0 },
                  { opacity: 1, offset: 0.14 },
                  { opacity: 1, offset: 0.8 },
                  { strokeDashoffset: -1, opacity: 0 },
                ],
                { duration: 335, easing: 'cubic-bezier(.27,.12,.25,1)' },
              )
              effects.push(beam)
              beam.onfinish = () => overlay.remove()
            }
          }
        }
      }
    } catch {
      // Environments without SVG / Web Animations still have the same static state.
      release()
      return
    }
    reduced.addEventListener?.('change', release)
    document.addEventListener('visibilitychange', release)
    return () => {
      release()
      reduced.removeEventListener?.('change', release)
      document.removeEventListener('visibilitychange', release)
    }
  }, [pulse, run, container])
}
