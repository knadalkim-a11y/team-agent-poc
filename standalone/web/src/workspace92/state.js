// Execution receipts are evidence of a route. Do not infer that an API call,
// a partial trial, or an unfinished confirmation followed the next edge.
export function routeMarks92(f, marks) {
  const jobs = Object.create(null)
  for (const [key, mark] of marks) {
    const row = mark.receipt
    const job = f.byJob[key]?.job
    if (!job || !row || row.via === 'api') continue
    // Receipts number matching rules from 1. Graph ports are indexed from 0.
    const kind = { next: 'ok', otherwise: 'other' }[row.via] || row.via
    const exit =
      !row.incomplete &&
      !row.outside84 &&
      job.exits.find(
        (e) =>
          (e.to || '') === (row.to || '') &&
          (row.via === 'match' ? e.id === 'match' + (row.rule - 1) : e.kind === kind),
      )
    jobs[key] = { label: mark.label, failed: !!mark.warn, key: exit?.id, to: exit?.to }
  }
  return { jobs, status: 'published' }
}
export const apiIdentity92 = (key, link) => JSON.stringify([key, link])
