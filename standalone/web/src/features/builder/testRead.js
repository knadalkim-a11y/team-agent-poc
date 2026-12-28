import { testWorkbook } from '../../shared/fileExchange99.js'
import { newId } from '../../domain/graph/actions.js'
import { trialPlan, signature } from '../../domain/graph/connectionPlan.js'
import { screened, outputFields, connName } from '../../domain/connections/plan.js'

// A response belongs to the editor's current trial only. Store unfiltered rows
// out of band so they never enter a procedure, run record or download.
const samples = new WeakMap()
const sampleKey = (link, lookup, trial) => {
  const { filters, match, ...request } = link
  return signature(request, lookup, trial)
}
export function filterSample100(answer, link, lookup, trial) {
  const cached = samples.get(answer)
  if (!cached || sampleKey(link, lookup, trial) !== cached.key) return null
  const items = []
  const requests = answer.requests.map((r, i) => {
    const rows = cached.rows[i].filter((row) => screened(link, row))
    for (const row of rows) items.push({ id: r.id + '.' + items.length, request_id: r.id, row })
    return { ...r, count: rows.length }
  })
  const next = {
    ...answer,
    stamp: newId('trial'),
    trial,
    requests,
    items,
    count: items.length,
    signature: signature(link, lookup, trial),
  }
  samples.set(next, cached)
  return next
}
export async function testRead({ bridge, op, link, trial, lookup, remaining, existing, notify, alive }) {
  const requests = trialPlan(op, link, trial, lookup, remaining, existing)
  const batch = readBatch(op, link, trial, lookup, requests)
  for (const [i, req] of requests.entries()) {
    if (!alive()) throw Error('시험 조회를 멈췄습니다.')
    notify(i + 1, requests.length)
    const { result } = op.fileMode99
      ? await testWorkbook(bridge, op, req.values, { outputs: link.outputs })
      : await bridge.submit({
          action: 'api_test',
          transient: true,
          api_id: op.id,
          version: op.version,
          expected_revision: op.revision ?? op.version,
          arguments: req.values,
          outputs: link.outputs,
        })
    if (!alive()) throw Error('시험 조회를 멈췄습니다.')
    if (result.status !== 'succeeded' || !['complete', 'empty'].includes(result.completeness))
      throw Error('전체 결과를 받지 못했습니다. 범위를 좁혀서 다시 조회하세요.')
    batch.accept(i, result)
  }
  return batch.finish()
}

// A new HTTP tool can reuse its one complete discovery response, but
// only for the exact direct-input request and operation just registered.
export function registrationTrial({ seed, op, link, trial, lookup }) {
  if (
    !seed?.rows?.length ||
    !op?.http101 ||
    op.local ||
    op.id !== seed.id ||
    op.version !== seed.version ||
    !seed.args ||
    seed.rows.length > 1000 ||
    Object.values(link.inputs).some((s) => !s.input || s.shared || s.table)
  )
    return null
  try {
    const requests = trialPlan(op, link, trial, lookup)
    if (requests.length !== 1) return null
    const { values } = requests[0]
    if (
      Object.keys(values).length !== Object.keys(seed.args).length ||
      Object.keys(values).some(
        (k) => !Object.hasOwn(seed.args, k) || JSON.stringify(values[k]) !== JSON.stringify(seed.args[k]),
      )
    )
      return null
    const batch = readBatch(op, link, trial, lookup, requests)
    batch.accept(0, {
      items: seed.rows.map((row) => ({
        row: Object.fromEntries(
          link.outputs.filter((k) => Object.hasOwn(row, k)).map((k) => [k, row[k]]),
        ),
      })),
    })
    const answer = batch.finish()
    answer.fromRegistration = true
    return answer
  } catch {
    // If an input still needs attention, offer the normal trial controls.
    return null
  }
}

function readBatch(op, link, trial, lookup, requests) {
  const items = []
  const raw = []
  let received = 0
  function accept(i, result) {
    const req = requests[i]
    const id = 'trial-' + i
    const rows = result.items.filter((item) => screened(link, item.row))
    if (result.transfer99) req.transfer99 = result.transfer99
    Object.assign(req, { id, status: 'succeeded', received: result.items.length, count: rows.length })
    received += result.items.length
    if (received <= 1000) raw.push(result.items.map((item) => item.row))
    if (items.length + rows.length > 1000)
      throw Error('결과가 많습니다. 조회 대상을 1,000건 이내로 선별하세요.')
    for (const { row } of rows) items.push({ id: id + '.' + items.length, request_id: id, row })
  }
  function finish() {
    const answer = {
      id: link.id,
      stamp: newId('trial'),
      signature: signature(link, lookup, trial),
      trial,
      requests,
      items,
      count: items.length,
      received,
      status: requests.length ? 'succeeded' : 'skipped',
      name: connName(link, op),
      input_labels: Object.fromEntries(op.inputs.map((p) => [p.name, p.label || p.name])),
      field_labels: Object.fromEntries(outputFields(link, op).map((f) => [f.path, f.label])),
    }
    if (received <= 1000 && !requests.some((req) => req.transfer99))
      samples.set(answer, { key: sampleKey(link, lookup, trial), rows: raw })
    return answer
  }
  return { accept, finish }
}
