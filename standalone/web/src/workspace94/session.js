import { useSyncExternalStore } from 'react'

// Per bridge, in memory only. One request can outlive the diagram that started it.
// Never retain inputs or responses when the request settles.
const sessions = new WeakMap()
function session(bridge) {
  if (!sessions.has(bridge)) sessions.set(bridge, { active: new Map(), listeners: new Set() })
  return sessions.get(bridge)
}
export function useActivity94(bridge) {
  const s = session(bridge)
  return useSyncExternalStore(
    (fn) => {
      s.listeners.add(fn)
      return () => s.listeners.delete(fn)
    },
    () => s.active,
  )
}
export function begin94(bridge, proc, trial) {
  const s = session(bridge)
  if (s.active.has(proc.id)) throw Error('진행 중인 작업을 확인해 주세요.')
  const owner = Symbol()
  const update = (frame, remove = false) => {
    const copy = new Map(s.active)
    if (remove) copy.delete(proc.id)
    else copy.set(proc.id, { owner, version: proc.version, trial, frame })
    s.active = copy
    for (const fn of [...s.listeners]) fn()
  }
  update(null)
  return {
    frame(frame) {
      if (s.active.get(proc.id)?.owner === owner) update(frame)
    },
    end() {
      if (s.active.get(proc.id)?.owner === owner) update(null, true)
    },
  }
}

// Only stable references are carried across the editor boundary. A new revision
// or following an explicit deep link must never resurrect an old response.
let handoff = null
export function edit94(key, job, io) {
  handoff = { key, job, io: io?.id && !io.link ? { job, id: io.id } : null }
}
export function focus94(key, job) {
  if (handoff && handoff.key === key && job && job !== handoff.job) {
    handoff = { key, job, io: null }
  }
}
export function read94(key) {
  return handoff?.key === key ? handoff : null
}
export function clear94() {
  handoff = null
}
