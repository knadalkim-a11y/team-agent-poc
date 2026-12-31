import { useState, useMemo, useLayoutEffect } from 'react'
import { useMedia } from '../../shared/WorkspaceUI.jsx'
import { Flow } from '../../shared/FlowContext.jsx'
import { MapEditor } from '../graph/Canvas.jsx'
import { graph } from '../../domain/graph/editor.js'
import { canvasKey, recallPosition } from '../../shared/continuity.js'
import { routeMarks, apiIdentity } from '../../domain/graph/markers.js'
import { publishedData114 } from '../../domain/graph/publishedData114.js'
import { PublishedTabs114, PublishedFlow114 } from './PublishedFlow114.jsx'

// Inspect a previous call without changing the active execution or following a new edge.
function inspectWhileRunning(unit, subject, api) {
  if (unit.completed.some((c) => c.jobKey === subject))
    unit.inspectData(null, { job: subject, ...(api ? { id: apiIdentity(subject, api.link) } : {}) })
  else if (subject === unit.activeKey && unit.io) unit.returnToRun()
}

export function PublishedGraph({
  proc,
  job,
  active,
  select,
  chooseTask,
  wide,
  expand,
  openTree,
  unit,
  reader,
  readTrace,
  showAPIs,
  hasPanel,
  onStage,
}) {
  const p = unit.p
  const [data, showData] = useState(true)
  const index = useMemo(
    () => (proc.data_flow ? publishedData114(unit, reader) : null),
    [proc.data_flow, p, unit.ioCalls, unit.display?.run, reader],
  )
  const f = useMemo(() => graph(p, proc), [p, proc])
  const memoryKey = canvasKey(proc.id, proc.version)
  const [previous] = useState(() => recallPosition(memoryKey))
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
  const trial = useMemo(() => routeMarks(f, unit.marks), [f, unit.marks])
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
    if (api) return unit.inspectData(null, { job: subject, id: apiIdentity(subject, api.link) })
    if (stage) return unit.open({ kind: 'stage', key: subject })
    if (pane === 'path' || pane === 'join' || pane === 'data')
      return select(task, false, true, meta?.to ? { pane, to: meta.to, label: meta.text } : null)
    return chooseTask(task)
  }
  const publishedView = {
    unit,
    proc,
    reader,
    readTrace,
    links,
    showLinks,
    showAPIs,
    openTree,
    onStage,
    cardIndex114: index,
  }
  const ctx = {
    f,
    p,
    id,
    stage,
    j,
    trial,
    select: choose,
    publishedView,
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
    <article
      className={'publishedPaths common92' + (wide ? ' wideFlow' : '') + (index ? ' published114' : '')}
    >
      {index && <PublishedTabs114 data={data} show={showData} ctx={ctx} />}
      {index && data ? (
        <PublishedFlow114 index={index} ctx={ctx} />
      ) : (
        <Flow.Provider value={ctx}>
          <div className={'desk79 edit80 flow81 continuous92' + (reader ? ' reading92' : '')}>
            <MapEditor />
          </div>
        </Flow.Provider>
      )}
    </article>
  )
}
