import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { projectScenario } from '../../domain/simulation/scenario.js'
import { inspectionCases } from '../../domain/simulation/inspection.js'

function hydrate({ spec, revision, basis, saved_at, reason }) {
  return {
    ...spec,
    revision,
    basis,
    reason,
    created: Date.parse(basis.created_at),
    edited: revision > 1 ? Date.parse(saved_at) : undefined,
    from: basis.published_version
      ? '게시 ' + basis.published_version + '판'
      : '초안 ' + basis.workflow_revision + '판',
  }
}

// Send one compact set of synthetic claims. Neither a run nor the editor's
// transient API samples, notes or attachments belong in this envelope.
export async function writeCriterion(
  bridge,
  workflow,
  row,
  { version, archive = false, reason = '' } = {},
) {
  const { basis, revision = 0, created, edited, from, reason: previous, ...spec } = row
  const item = await bridge.call('criteria', {
    workflow_id: workflow.id,
    workflow_revision: workflow.revision,
    expected_revision: revision,
    criterion_id: row.id,
    action: archive ? 'archive' : 'save',
    published_version: version,
    spec: archive ? undefined : spec,
    reason,
  })
  return archive ? null : hydrate(item)
}

const empty = Object.freeze({ items: [], inspection: false })
export function useCriteria(bridge, saved, ops, active) {
  const key = saved?.id
  const [book, setBook] = useState(empty)
  const [error, report] = useState('')
  const [loading, load] = useState(false)
  const seq = useRef(0)
  const reload = useCallback(
    async (signal) => {
      const id = ++seq.current
      if (!key || !active) return
      load(true)
      report('')
      try {
        const res = await bridge.call(
          'criteria?' + new URLSearchParams({ workflow_id: key }),
          undefined,
          signal,
        )
        if (id === seq.current && !signal?.aborted)
          setBook({ key, items: res.items.map(hydrate), inspection: res.inspection })
      } catch (e) {
        if (id === seq.current && !signal?.aborted) {
          setBook(empty)
          report(e.message || '저장한 검증 기준을 불러오지 못했습니다.')
        }
      } finally {
        if (id === seq.current && !signal?.aborted) load(false)
      }
    },
    [bridge, key, active],
  )
  useEffect(() => {
    const controller = new AbortController()
    const again = () => {
      if (!document.hidden) reload(controller.signal)
    }
    reload(controller.signal)
    document.addEventListener('visibilitychange', again)
    return () => {
      controller.abort()
      document.removeEventListener('visibilitychange', again)
    }
  }, [reload, ops])
  const current = book.key === key && active ? book : empty
  const original = saved?.versions?.find((v) => v.version === 1)?.definition
  const builtin = useMemo(() => {
    if (!current.inspection || !original) return []
    try {
      return inspectionCases(projectScenario(original, ops))
    } catch {
      return []
    }
  }, [current.inspection, original, ops])
  const cases = useMemo(() => [...current.items, ...builtin], [current.items, builtin])
  const persist = async (spec, { workflow = saved, ...opts } = {}) => {
    const item = await writeCriterion(bridge, workflow, spec, opts)
    seq.current++
    setBook((prev) => {
      const same = prev.key === workflow.id
      const keep = same ? prev.items.filter((c) => c.id !== spec.id) : []
      return {
        key: workflow.id,
        inspection: same && prev.inspection,
        items: item ? [item, ...keep] : keep,
      }
    })
    report('')
    load(false)
    return item
  }
  return { cases, built: builtin.length > 0, persist, error, loading, reload }
}
