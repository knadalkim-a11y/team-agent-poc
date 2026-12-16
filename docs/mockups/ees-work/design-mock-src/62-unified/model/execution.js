import { PROCEDURES, flatten, apiOf } from './model.js'

// Read-only, synthetic run. 'from' pins each input to a specific job attempt.
// We can compare it with later attempts, but never silently resolve it again.
const snapshots = [
  {
    id: 'eq',
    attempt: 1,
    time: '07:40:12',
    ms: 143,
    inputs: { factoryId: 'FAB-01' },
    outputs: { equipmentId: 'EQP-1042', model: 'P-120' },
  },
  {
    id: 'base',
    attempt: 1,
    time: '07:41:03',
    ms: 86,
    inputs: { model: { from: 'eq/1', key: 'model' } },
    outputs: { minLevel: 'WARN', interval: '8h' },
  },
  {
    id: 'run',
    attempt: 1,
    time: '07:42:03',
    ms: 101,
    inputs: { equipmentId: { from: 'eq/1', key: 'equipmentId' } },
    outputs: { state: 'RUN', uptime: '12h' },
  },
  {
    id: 'alert',
    attempt: 1,
    time: '07:42:18',
    ms: 249,
    inputs: {
      equipmentId: { from: 'eq/1', key: 'equipmentId' },
      level: { from: 'base/1', key: 'minLevel' },
    },
    outputs: { alarmId: 'AL-2048', alarmCode: 'W204' },
  },
  {
    id: 'events',
    attempt: 1,
    time: '07:43:06',
    ms: 162,
    inputs: { alarmId: { from: 'alert/1', key: 'alarmId' } },
    outputs: { eventTime: '07:42', count: 3 },
  },
  {
    id: 'alert',
    attempt: 2,
    time: '07:47:02',
    ms: 211,
    inputs: {
      equipmentId: { from: 'eq/1', key: 'equipmentId' },
      level: { from: 'base/1', key: 'minLevel' },
    },
    outputs: { alarmId: 'AL-2056', alarmCode: 'W310' },
  },
  {
    id: 'action',
    attempt: 1,
    time: '07:47:20',
    ms: 108,
    inputs: { code: { from: 'alert/2', key: 'alarmCode' } },
    outputs: { guide: '냉각수 유량 확인', group: '설비운영팀' },
  },
]
export function traceRun(procedure, records) {
  const jobs = flatten(procedure)
  const byKey = new Map(),
    byJob = new Map()
  const calls = records.map((r) => {
    const key = r.id + '/' + r.attempt
    const job = jobs.find((j) => j.id === r.id)
    const api = apiOf(job)
    if (byKey.has(key) || !api || r.attempt !== (byJob.get(r.id)?.length || 0) + 1)
      throw Error('Invalid attempt')
    const inputs = Object.entries(r.inputs).map(([name, ref]) => {
      if (!Object.hasOwn(api.inputs, name)) throw Error('Missing input')
      if (!ref?.from) return { name, value: ref }
      const producer = byKey.get(ref.from)
      if (!producer || !Object.hasOwn(producer.outputs, ref.key)) throw Error('Missing snapshot')
      const binding = job.inputs[name]
      if (binding.kind !== 'result' || binding.job !== producer.id || binding.key !== ref.key)
        throw Error('Reference mismatch')
      producer.consumers.push({ target: key, name, source: ref.key })
      return { name, value: producer.outputs[ref.key], ref, producer }
    })
    const call = { ...r, key, inputs, api, job, consumers: [] }
    byKey.set(key, call)
    if (!byJob.has(r.id)) byJob.set(r.id, [])
    byJob.get(r.id).push(call)
    return call
  })
  for (const call of calls) {
    for (const input of call.inputs) {
      if (!input.producer) continue
      const latest = byJob.get(input.producer.id).at(-1)
      if (latest !== input.producer) input.latest = latest
    }
  }
  return { procedure, calls, byKey, byJob }
}
export const shiftRun = traceRun(PROCEDURES.shift, snapshots)
export const resolveRun = (id, attempt) =>
  shiftRun.byKey.get(id + '/' + attempt) ||
  shiftRun.byJob.get(id)?.at(-1) ||
  shiftRun.byJob.get('alert').at(-1)
