import { BriefStrip } from '../review103/Brief.jsx'
import { reviewBrief, receipt } from '../review103/brief.js'
import './playback.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SkipBack, Play, Pause, SkipForward, RotateCcw, LocateFixed } from 'lucide-react'
import { simulationNarrative, runNarrative, playbackDelay } from './narrative.js'
import { useMedia } from '../../shared/WorkspaceUI.jsx'

// The transport has no reference to this player. It can only read snapshots,
// mark existing nodes and move *this* canvas after a user asks it to.
function targets(box, beat) {
  if (beat.index != null) return { from: box?.querySelector('[data-past95="' + beat.index + '"]') }
  const cards = Array.from(box?.querySelectorAll('.card80[data-target],.sheetRow101[data-target]') || [])
  const from = cards.find((c) => c.dataset.target === beat.key)
  const to = beat.to && cards.find((c) => c.dataset.target === beat.to)
  const call =
    beat.api &&
    Array.from(from?.querySelectorAll('[data-io-call]') || []).find((c) => c.dataset.ioCall === beat.api)
  return { from, to, call }
}
function within(box, el, smooth = false) {
  if (box.locateTask100) {
    box.locateTask100(el.closest('[data-key100]')?.dataset.key100, true, smooth)
    return
  }
  const a = box.getBoundingClientRect(),
    b = el.getBoundingClientRect()
  if (b.top < a.top + 18 || b.bottom > a.bottom - 18 || b.left < a.left || b.right > a.right) {
    box.scrollBy({
      top: b.top - a.top - Math.max(18, (a.height - b.height) / 2),
      left: b.left - a.left - (a.width - b.width) / 2,
      behavior: smooth ? 'smooth' : 'instant',
    })
  }
}
// Draw a single safely routed segment, never diagonal across unrelated lanes.
function travel(box, from, to, tone) {
  if (!from || !to) return
  const board = box.querySelector('.mapInner79,.sheetBody101')
  if (!board || !board.offsetWidth) return
  const track = Array.from(board.querySelectorAll('.pulse98,.visibleLine101')).find(
    (a) => a.dataset.lineFrom === from.dataset.target && a.dataset.lineTo === to.dataset.target,
  )
  const origin = board.getBoundingClientRect()
  const scale = origin.width / board.offsetWidth
  if (!scale) return
  const point = (el) => {
    const r = el.getBoundingClientRect()
    return {
      x: (r.left + r.width / 2 - origin.left) / scale,
      top: (r.top - origin.top) / scale,
      bottom: (r.bottom - origin.top) / scale,
    }
  }
  const a = point(from),
    b = point(to)
  const start = from.closest('.branchCol81'),
    end = to.closest('.branchCol81')
  const fork = end && !start ? point(end).top + 1 : start && !end ? point(start).bottom - 1 : null
  const y = fork || (a.bottom + b.top) / 2
  const stack = box.closest('.unified92')?.dataset.layout92 === 'stack'
  if (
    !track &&
    (b.top <= a.bottom + 3 ||
      !(
        (!stack && fork && y >= a.bottom && y <= b.top) ||
        (Math.abs(a.x - b.x) < 4 && b.top - a.bottom < 210)
      ))
  )
    return
  const svg = 'http://www.w3.org/2000/svg'
  const overlay = document.createElementNS(svg, 'svg')
  const path = document.createElementNS(svg, 'path')
  overlay.setAttribute('class', 'travel95')
  overlay.setAttribute('aria-hidden', 'true')
  path.setAttribute('stroke', tone === 'fail' || tone === 'empty' ? 'var(--caution95)' : 'var(--calm95)')
  path.setAttribute('pathLength', '1')
  path.setAttribute(
    'd',
    track?.getAttribute('d') || 'M' + a.x + ' ' + a.bottom + ' V' + y + ' H' + b.x + ' V' + b.top,
  )
  overlay.append(path)
  ;(track?.closest('.react-flow__viewport') || board).append(overlay)
  return overlay
}
function usePlaybackFrame(container, beat, paused, reduced, duration, epoch, layout) {
  useEffect(() => {
    const box = container.current
    if (!box || !beat) return
    const { from, to, call } = targets(box, beat)
    if (!from) return
    from.dataset.explain95 = beat.tone || 'step'
    if (call) call.dataset.explain95 = beat.tone || 'step'
    if (to) to.dataset.arrive95 = 'true'
    const wire = call?.closest?.('.nodeApi91')?.previousElementSibling
    if (wire?.matches('.innerWire91')) wire.dataset.transfer95 = 'true'
    const beam = !(reduced || paused) && travel(box, from, to, beat.via)
    if (beam) beam.style.setProperty('--travel95', Math.floor(duration * 0.76) + 'ms')
    return () => {
      delete from.dataset.explain95
      if (call) delete call.dataset.explain95
      if (to) delete to.dataset.arrive95
      if (wire?.dataset.transfer95) delete wire.dataset.transfer95
      if (beam) beam.remove()
    }
  }, [
    container,
    beat?.key,
    beat?.api,
    beat?.to,
    beat?.tone,
    beat?.id,
    paused,
    reduced,
    duration,
    epoch,
    layout,
  ])
}
export function ReplayPlayer({ container, beats, mode, pending, layout, reading, archive, onBack }) {
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const [cursor, move] = useState(0)
  const [held, hold] = useState(reduced)
  const [hidden, hide] = useState(() => document.hidden)
  const [rate, speed] = useState(1)
  const [repeat, again] = useState(0)
  const [stopped, stop] = useState('')
  const index = Math.min(cursor, beats.length - 1)
  const beat = beats[index]
  const last = index === beats.length - 1
  const end = last && stopped === beat?.id && !pending
  const frozen = held || hidden || end
  const duration = beat ? playbackDelay(beat, rate) : 3200
  useLayoutEffect(() => {
    const f = () => hide(document.hidden)
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])
  useEffect(() => {
    if (reduced) hold(true)
  }, [reduced])
  // The final line stays readable. Appending a confirmed event extends the
  // sequence without resetting a reader who has pressed Pause.
  useEffect(() => {
    if (!beat || frozen) return
    if (stopped === beat.id && !last) {
      move(index + 1)
      stop('')
      return
    }
    if (stopped === beat.id) return
    const timer = setTimeout(() => stop(beat.id), duration)
    return () => clearTimeout(timer)
  }, [index, beat?.id, duration, repeat, frozen, last, stopped])
  useEffect(() => {
    if (end && onBack) onBack()
  }, [end, onBack])
  const following = useRef(true)
  // A manual choice wins. Never change the inspector, document focus, or the
  // active job just to illustrate a previous decision.
  useLayoutEffect(() => {
    const box = container.current
    if (!box) return
    const root = box.closest('.desk79')
    const manual = (e) => {
      if (!e.target?.closest?.('.steps95')) following.current = false
    }
    const listen = ['wheel', 'touchmove', 'pointerdown', 'keydown']
    for (const evt of listen) root?.addEventListener(evt, manual, { capture: true, passive: true })
    return () => {
      for (const evt of listen) root?.removeEventListener(evt, manual, true)
    }
  }, [container])
  useLayoutEffect(() => {
    if (archive || reading) following.current = false
    if (!following.current || !beat || hidden || reduced) return
    const box = container.current
    if (!box) return
    const id = requestAnimationFrame(() => {
      if (!following.current || !box.isConnected || !box.clientHeight) return
      const { from, call } = targets(box, beat)
      if (from) within(box, from.offsetHeight < box.clientHeight - 30 ? from : call || from, index > 0)
    })
    return () => cancelAnimationFrame(id)
  }, [container, index, beat?.id, hidden, reading, reduced, repeat])
  usePlaybackFrame(container, beat, frozen, reduced, duration, repeat, layout)
  if (!beat) return null
  const go = (i) => {
    move(i)
    hold(true)
    stop('')
    again((n) => n + 1)
  }
  const control = () => {
    if (end) {
      following.current = !reading
      move(0)
      hold(false)
      stop('')
      again((n) => n + 1)
    } else hold((prev) => !prev)
  }
  const name = end ? '설명 다시 보기' : held ? '설명 재생' : '설명 일시정지'
  const Control = end ? RotateCcw : held ? Play : Pause
  const locate = () => {
    if (archive) {
      archive(beat)
      return
    }
    const box = container.current
    const { from, call } = targets(box, beat)
    if (from) {
      following.current = !reading
      within(box, call || from, !reduced)
    }
  }
  const type = beat.tone || 'step'
  useEffect(() => {
    if (!archive || beat?.index == null || !container.current) return
    const pill = targets(container.current, beat).from
    const row = pill?.parentElement
    if (!row || !pill) return
    const a = row.getBoundingClientRect(),
      b = pill.getBoundingClientRect()
    if (b.left < a.left || b.right > a.right)
      row.scrollBy({ left: b.left - a.left - 12, behavior: reduced ? 'instant' : 'smooth' })
  }, [beat?.index, container, reduced])
  return (
    <div
      className="steps95"
      data-tone95={type}
      data-id95={beat.id}
      data-hold95={frozen ? 'yes' : 'no'}
      role="group"
      aria-label={mode + ' 경로 설명'}
    >
      {onBack ? (
        <button type="button" className="backBrief103" onClick={onBack}>
          결과 보기
        </button>
      ) : (
        <div className="legend95">
          <b>{mode}</b>
          <span>
            {index + 1} / {beats.length}
          </span>
        </div>
      )}
      <button
        type="button"
        className="point95"
        title={beat.title + ' · ' + beat.detail + ' (그래프에서 찾기)'}
        aria-label={beat.title + ' ' + beat.detail + ' 설명 위치 보기'}
        onClick={locate}
      >
        <span className="stepTitle95">
          {beat.title} <LocateFixed size={13} aria-hidden />
        </span>
        <span className="stepDetail95">{beat.detail}</span>
      </button>
      <div className="ctrl95">
        <button
          type="button"
          title="이전 설명"
          aria-label="이전 설명"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          <SkipBack size={16} />
        </button>
        <button type="button" title={name} aria-label={name} className="play95" onClick={control}>
          <Control size={17} />
        </button>
        <button
          type="button"
          title="다음 설명"
          aria-label="다음 설명"
          disabled={last}
          onClick={() => go(index + 1)}
        >
          <SkipForward size={16} />
        </button>
        <button
          type="button"
          title="설명 속도 변경"
          aria-label={'설명 속도 ' + rate + '×'}
          className="pace95"
          onClick={() => speed((x) => (x === 1 ? 0.7 : x === 0.7 ? 1.5 : 1))}
        >
          {rate}×
        </button>
      </div>
      <div className="parts95" aria-hidden="true">
        <span style={{ width: ((index + (end ? 1 : 0)) / beats.length) * 100 + '%' }} />
        {!end && (
          <i
            key={beat.id + repeat + rate}
            style={{
              left: (index / beats.length) * 100 + '%',
              width: 100 / beats.length + '%',
              animationPlayState: frozen ? 'paused' : 'running',
              animationDuration: duration + 'ms',
            }}
          />
        )}
      </div>
    </div>
  )
}
export function ReplayExplanation({ container, unit, trial, p, layout, reader }) {
  const snapshot = trial?.scenarioCheck || trial?.rehearsal95
  const d = unit?.display
  const beats = useMemo(
    () => (snapshot ? simulationNarrative(p, snapshot.result) : runNarrative(unit)),
    [p, snapshot?.result, unit?.completed, d?.run, unit?.target, unit?.motion],
  )
  const [showing, play] = useState(null)
  if (reader || !beats.length) return null
  const id = snapshot ? 'case-' + snapshot.result.spec.id + '-' + snapshot.revision : 'run-' + d.run.id
  const finished = unit?.packet && !unit.motion && receipt(d?.run)
  const key =
    snapshot?.result?.trace?.waiting ||
    (!unit?.motion && unit?.packet?.waiting && d?.run?.path?.current) ||
    finished?.key ||
    null
  const brief =
    key &&
    !trial?.scenarioCheck &&
    reviewBrief(unit?.p || p, key, { run: d?.run, trace: snapshot?.result?.trace })
  const token = key && id + '-' + key + '-' + (d?.run?.revision ?? '')
  if (brief && showing !== token)
    return (
      <BriefStrip
        brief={brief}
        play={() => play(token)}
        inspect={unit ? (e, v) => unit.inspectData(e, { job: v.job, id: v.id }) : null}
      />
    )
  return (
    <ReplayPlayer
      key={id}
      onBack={brief ? () => play(null) : null}
      beats={beats}
      container={container}
      layout={layout}
      pending={!!unit?.motion}
      reading={!!(unit?.io || trial?.inspectingScenario)}
      mode={trial?.scenarioCheck ? '가정 설명' : snapshot || d.trial ? '시험 설명' : '수행 설명'}
    />
  )
}
