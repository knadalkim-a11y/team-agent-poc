import { useSyncExternalStore } from 'react'

// Per bridge, in memory only. One request can outlive the diagram that started it.
// Never retain inputs or responses when the request settles.
const sessions = new WeakMap()
function session(bridge) {
  if (!sessions.has(bridge)) {
    const listeners = new Set()
    sessions.set(bridge, {
      active: new Map(),
      index: new Map(),
      listeners,
      subscribe(fn) {
        listeners.add(fn)
        return () => listeners.delete(fn)
      },
    })
  }
  return sessions.get(bridge)
}
// A new API frame only changes its own procedure. The list needs a new
// snapshot on start and finish, never on every row of an in-flight request.
export function useActivity(bridge, id) {
  const s = session(bridge)
  return useSyncExternalStore(s.subscribe, () => (id === undefined ? s.index : s.active.get(id)))
}
export function beginActivity(bridge, proc, trial) {
  const s = session(bridge)
  if (s.active.has(proc.id)) throw Error('진행 중인 작업을 확인해 주세요.')
  const owner = Symbol()
  const update = (frame, remove = false) => {
    if (remove || !s.active.has(proc.id)) {
      s.index = new Map(s.index)
      if (remove) s.index.delete(proc.id)
      else s.index.set(proc.id, trial ? 'trial' : 'live')
    }
    if (remove) s.active.delete(proc.id)
    else s.active.set(proc.id, { owner, version: proc.version, trial, frame })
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
export function rememberEdit(key, job, io) {
  handoff = { key, job, io: io?.id && !io.link ? { job, id: io.id } : null }
}
export function rememberFocus(key, job) {
  if (handoff && handoff.key === key && job && job !== handoff.job) {
    handoff = { key, job, io: null }
  }
}
export function readActivity(key) {
  return handoff?.key === key ? handoff : null
}
export function clearActivity() {
  handoff = null
}
