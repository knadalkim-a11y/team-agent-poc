import { useState, useMemo, useLayoutEffect } from 'react'
import { useMedia } from '../shared.jsx'
import { Flow } from '../builder/Context.jsx'
import { MapEditor } from '../builder/Canvas.jsx'
import { graph } from '../builder/graph.js'
import { canvasKey92, recalled92 } from './continuity.js'
import { routeMarks92, apiIdentity92 } from './state.js'

// Inspect a previous call without changing the active execution or following a new edge.
function inspectWhileRunning(unit, subject, api) {
  if (unit.completed.some((c) => c.jobKey === subject))
    unit.inspect90(null, { job: subject, ...(api ? { id: apiIdentity92(subject, api.link) } : {}) })
  else if (subject === unit.activeKey && unit.io) unit.returnToRun93()
}

export function Published92({
  proc,
  job,
  active,
  select,
  chooseTask94,
  wide,
  expand,
  openTree,
  unit,
  reader,
  showAPIs,
  hasPanel,
  onStage,
}) {
  const p = unit.p
  const f = useMemo(() => graph(p, proc), [p, proc])
  const memoryKey = canvasKey92(proc.id, proc.version)
  const [previous] = useState(() => recalled92(memoryKey))
  const [zoom, setZoom] = useState(() => previous?.zoom || 1)
  const [fold, setFold] = useState(() => new Set())
  const [jump, to] = useState(0)
  const [links, showLinks] = useState(true)
  const phone = useMedia('(max-width:760px)')
  const narrow = useMedia('(max-width:999px)')
  const picked = reader ? job?.id : unit.ioJob || unit.activeKey || job?.id || active?.id
  const j = f.byJob[picked] || f.jobs[0]
  const stage = j?.stage
  const id = j?.job.id || 'root'
  const trial = useMemo(() => routeMarks92(f, unit.marks), [f, unit.marks])
  useLayoutEffect(() => {
    if (!stage || !fold.has(stage.id)) return
    setFold((current) => {
      if (!current.has(stage.id)) return current
      const next = new Set(current)
      next.delete(stage.id)
      return next
    })
  }, [id, stage?.id])
  function choose(key, pane, meta) {
    const api = f.byApi[key]
    const stage = f.byStage[key]?.stage
    const subject = api?.job.id || stage?.jobs[0]?.id || key
    const task = proc.byId.get(subject)
    if (!task) return
    if (reader) return select(task, true)
    if (unit.busy) return inspectWhileRunning(unit, subject, api)
    if (api) return unit.inspect90(null, { job: subject, id: apiIdentity92(subject, api.link) })
    if (stage) return unit.open({ kind: 'stage', key: subject })
    if (pane === 'path' || pane === 'join' || pane === 'data')
      return select(task, false, true, meta?.to ? { pane, to: meta.to, label: meta.text } : null)
    return chooseTask94(task)
  }
  const view92 = { unit, proc, reader, links, showLinks, showAPIs, openTree, onStage }
  const ctx = {
    f,
    p,
    id,
    stage,
    j,
    trial,
    select: choose,
    view92,
    memoryKey,
    issues: [],
    supported: true,
    rail: !openTree,
    phone,
    narrow,
    wide,
    focusMap: expand,
    panel: hasPanel,
    locked: unit.busy,
    fold,
    setFold,
    jump: JSON.stringify([jump, id, stage?.id]),
    to,
    zoom,
    setZoom,
    nameHere: () => {},
  }
  return (
    <article className={'publishedPaths common92' + (wide ? ' wideFlow' : '')}>
      <Flow.Provider value={ctx}>
        <div className={'desk79 edit80 flow81 continuous92' + (reader ? ' reading92' : '')}>
          <MapEditor />
        </div>
      </Flow.Provider>
    </article>
  )
}
