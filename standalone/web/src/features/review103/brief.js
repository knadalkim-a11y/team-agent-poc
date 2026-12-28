// Resolve the same reference in a design preview, a dry-run trace, or an
// execution. Preview values are never consulted by the latter two paths.
import { makeKey } from '../../domain/connections/plan.js'
import { visibleInput, shortValue } from '../../domain/fields.js'
import { reviewSources, refFrom, valueRef, hasResult } from '../../domain/reviewRefs.js'
import { rowText, columnId, fromRun, fromTrial, reviewInfo, chosenFields } from './result.js'

export function planned(p, key) {
  const refs = reviewSources(p.byId.get(key)?.node)
  const automatic = !refs.length && reviewInfo(p, key)
  return automatic
    ? [automatic]
    : refs.map((ref) => reviewInfo(p, key, undefined, false, ref)).filter(Boolean)
}
export function presentedLabel(source, f) {
  return (source.field === columnId(f) && source.label) || f.label || columnId(f)
}
export function fieldList(groups) {
  return groups.flatMap((g) =>
    (g.fields || chosenFields(g.call, g.source)).map((f) => {
      const ref = refFrom(g.source, columnId(f))
      return {
        ref,
        key: valueRef(ref),
        label: presentedLabel(g.source, f),
        name: g.call.title,
        job: g.step.key,
        no: g.step.no,
        id: makeKey(g.step.key, g.call.l.id),
        wire: g.call.l.id,
        field: f,
      }
    }),
  )
}
export function displayDatum(row, f) {
  const v = row?.[columnId(f)]
  return v == null || (typeof v === 'string' && !v.trim()) ? '값 없음' : rowText(row, f)
}
export function receipt(run) {
  if (!run || run.status !== 'completed') return null
  const entry = run.path?.receipts?.at(-1)
  const key = entry?.job_id
  const job = run.jobs?.[key],
    n = run.definition?.nodes?.[key]
  if (!n || job?.status !== 'completed' || (!n.review_source && !n.review_draft)) return null
  const event = job.timeline?.filter((x) => x.attempt === job.current_attempt).at(-1)
  if (!event || event.held || !['completed', 'action_required'].includes(event.verdict)) return null
  return { key, caption: n.review_caption, event }
}
function inputLine(p, node, run, trace) {
  const ref = node.context_input
  if (!ref) return ''
  const step = p.byId.get(ref.job_id)
  const f = step?.node.inputs?.find((x) => x.id === ref.input)
  if (!visibleInput(f)) return ''
  if (run && !run.path?.receipts?.some((e) => e.job_id === ref.job_id)) return ''
  const val = run
    ? run.inputs?.[ref.input]
    : trace?.steps?.find((t) => t.key === step.key)?.context104?.[ref.input]
  return val === undefined || val === null || !String(val).trim()
    ? ''
    : (f.label || f.name || '입력') + ' ' + shortValue(val)
}
function asNote(groups, subject) {
  const chunks = []
  for (const g of groups) {
    if (g.reason || !g.rows.length) continue
    if (g.rows.length > 1) {
      chunks.push(
        g.call.title + ' ' + g.rows.length + '건 (' + g.columns.map((x) => x.label).join(', ') + ')',
      )
    } else {
      const row = g.rows[0]
      for (const c of g.columns) {
        const value = displayDatum(row, c.field)
        if (value !== '값 없음') chunks.push(c.noteLabel + ' ' + value)
      }
    }
  }
  if (!chunks.length) return ''
  if (subject && !chunks.includes(subject)) chunks.unshift(subject)
  const text = chunks.join(' · ')
  return text.length <= 1200 ? text : ''
}
export function summarize(node, items, subject = '') {
  if (!items.length) return null
  const all = fieldList(items)
  const groups = items.map((info) => {
    const columns = fieldList([info]).map((c) => ({
      ...c,
      noteLabel: all.some((x) => x.key !== c.key && x.label === c.label)
        ? c.no + ' ' + c.name + ' · ' + c.label
        : c.label,
    }))
    const issue = info.reason || (!info.rows?.length ? '이번 조회 결과가 0건입니다.' : '')
    const allRows = issue ? [] : info.rows
    const rows = info.indices && !issue ? info.indices.map((i) => allRows[i]) : allRows
    const incomplete = !!issue || !hasResult(rows, info.source)
    const mustExplain = incomplete && info.source.whenMissing === 'note'
    return { ...info, reason: issue, columns, mustExplain, incomplete, rows, allRows }
  })
  const lines = groups.flatMap((g) =>
    g.reason
      ? []
      : g.rows.length > 1
        ? [{ ...g.columns[0], key: g.api, label: g.call.title, value: g.rows.length + '건', many: true }]
        : g.columns.map((c) => ({ ...c, value: displayDatum(g.rows[0], c.field) })),
  )
  const fallback = groups.some((g) => g.mustExplain)
  const draft = !!node.review_draft && !fallback
  const note = draft ? asNote(groups, subject) : ''
  const info = groups.find((g) => !g.reason) || groups[0]
  return {
    kind: 'review',
    info,
    lines,
    groups,
    note,
    draft,
    fallback,
    node,
    subject,
    caption: node.review_caption || '',
  }
}
export function reviewBrief(p, key, { run, trace } = {}) {
  const task = p?.byId?.get(key)
  if (!task || (!run && !trace)) return null
  const node = task.node
  if (run?.version != null && p.version != null && run.version !== p.version) return null
  const item = trace?.steps?.find((t) => t.key === key)
  const refs = reviewSources(node)
  if (!run && !item?.wait) return null
  if (
    run &&
    !run.path?.receipts?.some((e) => e.job_id === key) &&
    run.path?.current !== key &&
    !run.jobs?.[key]?.current_attempt
  )
    return null
  const values = (refs.length ? refs : [undefined])
    .map((ref) => {
      const group = run ? fromRun(p, key, run, false, ref) : fromTrial(p, item, trace, false, ref)
      if (group || !ref) return group
      // A removed or restricted source must never silently become optional, even
      // if a second source in the same checklist can be displayed.
      return {
        step: { key: ref.job_id, no: p.byId.get(ref.job_id)?.no },
        call: { title: '이전 조회', l: { id: ref.connection_id }, fields: [] },
        source: ref,
        fields: [],
        rows: [],
        reason: '이전 조회 결과를 볼 수 없습니다. 접근 권한과 연결을 확인하세요.',
        api: makeKey(ref.job_id, ref.connection_id),
      }
    })
    .filter(Boolean)
  return summarize(node, values, inputLine(p, node, run, trace))
}
