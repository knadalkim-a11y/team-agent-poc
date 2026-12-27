import { newId } from '../../domain/graph/actions.js'
import { trialPlan, signature } from '../../domain/graph/connectionPlan.js'
import { screened, outputFields, connName } from '../../domain/connections/plan.js'

export async function testRead({ bridge, op, link, trial, lookup, remaining, existing, notify, alive }) {
  const requests = trialPlan(op, link, trial, lookup, remaining, existing)
  const items = []
  let received = 0
  for (const [i, req] of requests.entries()) {
    if (!alive()) throw Error('시험 조회를 멈췄습니다.')
    notify(i + 1, requests.length)
    const { result } = await bridge.submit({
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
    const id = 'trial-' + i
    const rows = result.items.filter((item) => screened(link, item.row))
    Object.assign(req, { id, status: 'succeeded', received: result.items.length, count: rows.length })
    received += result.items.length
    if (items.length + rows.length > 1000)
      throw Error('결과가 많습니다. 조회 대상을 1,000건 이내로 선별하세요.')
    for (const { row } of rows) items.push({ id: id + '.' + items.length, request_id: id, row })
  }
  return {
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
}
