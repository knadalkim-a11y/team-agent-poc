// Only the two public example snapshots are searchable by value. Neither typed
// draft text nor the user's trial values are copied to the directory or export.
import { examples, versionFor, jobTitle } from './evidence.js'
import { knowledge as k } from './knowledge.js'
import { normalizeSearch } from './model/business.js'

const historyItems = Object.values(examples).flatMap((run) => {
  const plan = versionFor(run)
  return run.calls.map((call) => {
    const p = plan.local.get(call.id)
    const values = [...new Set([...Object.values(call.outputs), ...call.inputs.map((i) => i.value)])].map(
      String,
    )
    return {
      id: 'receipt~' + run.id + '~' + call.key,
      kind: 'proc',
      badge: '실행 예시',
      caption: run.id + ' · ' + call.time + ' · ' + call.attempt + '차',
      route: ['history', run.id, call.id, String(call.attempt)],
      name: jobTitle(p),
      values,
      tokens: normalizeSearch([run.id, jobTitle(p), p.proc.name, call.time, ...values].join(' ')),
    }
  })
})
export const recordTokens = (run) =>
  historyItems
    .filter((x) => x.route[1] === run)
    .map((x) => x.tokens)
    .join(' ')
export function extraResults(query, pid = 'shift') {
  const q = normalizeSearch(query)
  const words = query.toLowerCase().trim().split(/\s+/)
  if (q.length < 2) return []
  const history = historyItems
    .filter(
      (t) =>
        words.every((w) => t.tokens.includes(w)) &&
        words.some((w) =>
          [...t.values, t.route[1], t.caption].some((s) => normalizeSearch(s).includes(w)),
        ),
    )
    .map((t) => {
      const matching = t.values.find((v) => words.some((w) => normalizeSearch(v).includes(w)))
      return { ...t, name: matching ? matching + ' · ' + t.name : t.name }
    })
  const positions = (k.byProc[pid] || [])
    .filter(
      (p) =>
        p.job.no === q ||
        normalizeSearch(p.job.name).includes(q) ||
        (q.includes('.') &&
          words.length > 1 &&
          words.every((w) => normalizeSearch([p.proc.name, p.job.no, p.job.name].join(' ')).includes(w))),
    )
    .map((p) => ({
      id: 'place~' + p.key,
      name: jobTitle(p),
      kind: 'proc',
      badge: '작업',
      caption: p.proc.name,
      route: ['procedures', pid, p.job.id],
    }))
  return [...history, ...positions]
}
export function includeResults(items, nodes, q) {
  if (!items) return nodes
  const extra = items(q)
  return /^[a-z]+[-0-9]|\d+\.\d+/i.test(q.trim()) ? [...extra, ...nodes] : [...nodes, ...extra]
}
