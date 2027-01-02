import { decodeFile, encodeFile, openOriginals } from '../../shared/files.js'
import { registrationView } from './exchange110.js'
import { register99, getAsset99, testWorkbook } from '../../shared/fileExchange99.js'
import { newId } from '../../domain/graph/actions.js'
import { trialPlan, signature } from '../../domain/graph/connectionPlan.js'
import { screened, outputFields, connName } from '../../domain/connections/plan.js'

// A response belongs to the editor's current trial only. Store unfiltered rows
// out of band so they never enter a procedure, run record or download.
const samples = new WeakMap()
const exchanges = new WeakMap()
export const exchangeFor = (answer) => exchanges.get(answer)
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
  if (exchanges.has(answer)) exchanges.set(next, exchanges.get(answer))
  return next
}
async function invoke(bridge, op, values, { outputs, file_outputs }, alive) {
  if (op.fileMode99) return testWorkbook(bridge, op, values, { outputs })
  const ref = {
    api_id: op.id,
    version: op.version,
    outputs,
    ...(file_outputs?.length ? { file_outputs } : {}),
  }
  const part = op.inputs.find((p) => p.in === 'file')
  if (part) {
    const { [part.name]: refs, ...args } = values
    const originals = refs.map((r) => r?.original && getAsset99(r))
    if (originals.some((file) => !file)) throw Error('전송할 원본 파일을 다시 선택하세요.')
    await openOriginals(originals, ['*'], 3, { forward: true })
    const files = []
    for (const file of originals) files.push({ name: file.name, content: await encodeFile(file) })
    if (!alive()) throw Error('파일 전송을 취소했습니다.')
    return bridge.call('file-probe', {
      ...ref,
      request_id: newId('req'),
      ...(files.length === 1 ? files[0] : { files }),
      arguments: args,
      confirm_file: true,
    })
  }
  return bridge.submit({
    ...ref,
    action: 'api_test',
    transient: true,
    inspect: true,
    expected_revision: op.revision ?? op.version,
    arguments: values,
  })
}

export async function testRead({ bridge, op, link, trial, lookup, remaining, existing, notify, alive }) {
  const requests = trialPlan(op, link, trial, lookup, remaining, existing)
  const batch = readBatch(op, link, trial, lookup, requests)
  const observations = []
  const files = {}
  for (const [i, req] of requests.entries()) {
    if (!alive()) throw Error('API 호출을 멈췄습니다.')
    notify(i + 1, requests.length)
    let inspection
    try {
      const reply = await invoke(bridge, op, req.values, link, alive)
      if (!alive()) throw Error('API 호출을 멈췄습니다.')
      const { files: received, ...view } = reply.inspection || {}
      inspection = received ? view : reply.inspection
      for (const f of received || []) {
        if (!link.file_outputs?.includes(f.path)) continue
        const file = new File([decodeFile(f.base64)], f.name, { type: f.media_type })
        const asset = await register99(file, ['*'], true)
        ;(files[f.path] ||= []).push({ ...asset, named: f.named, media_type: f.media_type })
      }
      const { result } = reply
      if (result.status !== 'succeeded' || !['complete', 'empty'].includes(result.completeness))
        throw Error('전체 결과를 받지 못했습니다. 범위를 좁혀서 다시 조회하세요.')
      batch.accept(i, result)
      if (inspection) observations.push(inspection)
    } catch (error) {
      if (!alive()) throw error
      const view = { ...(error.inspection || inspection) }
      delete view.files
      const message = error.message || '서비스와 연결을 확인하세요.'
      const failure = {
        ...view,
        error: {
          summary:
            view?.http_status >= 200 && view?.http_status < 300
              ? '응답을 받았지만 결과를 사용할 수 없습니다.'
              : view?.http_status
                ? 'API 호출에 실패했습니다.'
                : '호출을 완료하지 못했습니다.',
          message,
        },
      }
      if (requests.length > 1)
        failure.notice = [
          i + 1 + '번째 요청에서 중지했습니다. 일부 결과는 전달하지 않습니다.',
          failure.notice,
        ]
          .filter(Boolean)
          .join(' ')
      throw Object.assign(Error(message), { data110: [failure] })
    }
  }
  const answer = batch.finish()
  if (Object.keys(files).length) answer.files = files
  if (observations.length && observations.length === requests.length) exchanges.set(answer, observations)
  return answer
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
    batch.accept(0, { items: seed.rows.map((row) => ({ row })) })
    const answer = batch.finish()
    const view = registrationView.get(seed)
    if (view) exchanges.set(answer, [view])
    answer.fromRegistration = true
    return answer
  } catch {
    // If an input still needs attention, offer the normal trial controls.
    return null
  }
}

function readBatch(op, link, trial, lookup, requests) {
  const fields = outputFields(link, op)
  // A registration sample or a full HTTP response can contain additional
  // fields. Keep them in the JSON inspector only, never in downstream rows.
  const project = ({ row }) =>
    Object.fromEntries(fields.filter((f) => Object.hasOwn(row, f.path)).map((f) => [f.path, row[f.path]]))
  const items = []
  const raw = []
  let received = 0
  function accept(i, result) {
    const req = requests[i]
    const id = 'trial-' + i
    const selected = result.items.map(project)
    const rows = selected.filter((row) => screened(link, row))
    if (result.transfer99) req.transfer99 = result.transfer99
    Object.assign(req, { id, status: 'succeeded', received: result.items.length, count: rows.length })
    received += result.items.length
    if (received <= 1000) raw.push(selected)
    if (items.length + rows.length > 1000)
      throw Error('결과가 많습니다. 조회 대상을 1,000건 이내로 선별하세요.')
    for (const row of rows) items.push({ id: id + '.' + items.length, request_id: id, row })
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
      field_labels: Object.fromEntries(fields.map((f) => [f.path, f.label])),
    }
    if (received <= 1000 && !requests.some((req) => req.transfer99))
      samples.set(answer, { key: sampleKey(link, lookup, trial), rows: raw })
    return answer
  }
  return { accept, finish }
}
