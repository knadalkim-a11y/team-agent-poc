// Fixture transport for the offline HTML. Production execution is always server-side.
import {
  makeKey,
  pin,
  linksOf,
  firstIssue,
  match,
  typed,
  screened,
  join,
  newLink,
  connName,
  connectionSummary,
  sourcesFor,
  withLinks,
} from '../../../../../standalone/web/src/connections/plan.js'
import { project, columns, uid } from './schema.mjs'
import { starterApis, latest } from './examples.mjs'
export const compactSteps = (steps) => steps.map(({ job, number }) => ({ node: job, no: number }))
export function operations(catalog, system) {
  const top = new Set(latest(catalog))
  return catalog
    .filter((a) => a.system === system)
    .map((a) => {
      // Hints are optional. A broken, unused version must not block editing another task.
      let rows = []
      try {
        rows = project(a)
      } catch {}

      const hints = (path) =>
        [
          ...new Set(
            rows
              .map((r) => r.vals[path])
              .filter((v) => v != null)
              .map(String),
          ),
        ].slice(0, 25)
      return {
        id: a.id,
        version: a.version,
        name: a.name,
        method: a.method,
        service: a.system,
        purpose: a.purpose,
        selectable: top.has(a),
        fixture: a,
        inputs: a.inputs.map((p) => ({ ...p, name: p.key, examples: p.match ? hints(p.match) : [] })),
        fields: columns(a).map((f) => ({ ...f, path: f.key, examples: hints(f.key) })),
      }
    })
}
export function linkedExample(doc, which) {
  const catalog = operations(starterApis(), doc.system)
  const [first, second] = doc.stages[0].jobs
  const last = doc.stages[1].jobs[0]
  const jig = which === 'jig',
    alarm = which === 'alarm'
  const a = catalog.find((x) => x.id === (jig ? 'jigs' : alarm ? 'alarms' : 'lots'))
  const b = catalog.find((x) => x.id === (jig ? 'history' : alarm ? 'guide' : 'review-one'))
  const one = newLink(a, uid()),
    two = newLink(b, uid())
  one.filters = jig
    ? [{ field: 'data[].usage', op: 'gte', value: 500 }]
    : alarm
      ? [{ field: 'result.equipment[].alarms[].level', op: 'gte', value: 3 }]
      : [
          { field: 'data.lots[].temp', op: 'gt', other: 'data.lots[].limits.max' },
          { field: 'data.lots[].temp', op: 'lt', other: 'data.lots[].limits.min' },
        ]
  if (!jig && !alarm) one.match = 'any'
  for (const p of b.inputs.filter((p) => p.required)) {
    const f = a.fields.find((f) => f.label === p.label)
    two.inputs[p.name] = join({ job_id: first.id, connection_id: one.id }, f, p)
  }
  const title = jig
    ? '점검 대상 지그와 보전 이력 확인'
    : alarm
      ? '긴급 알람과 대응 지침 확인'
      : '허용 범위 이탈 LOT와 조치 확인'
  const note = jig
    ? '보전 이력이 없는 지그를 현장 기록과 대조해 주세요.'
    : alarm
      ? '조치 지침이 없는 알람은 담당 팀에 확인해 주세요.'
      : '측정 온도와 허용 범위를 비교하고 재측정 대상을 확인해 주세요.'
  Object.assign(first, {
    kind: 'linked',
    name: title,
    instructions: '',
    confirmation_notes: note,
    ...withLinks(first, [one, two]),
  })
  if (jig) {
    const third = newLink(b, uid())
    third.label = '정밀 교정 이력 조회'
    third.inputs = {
      ...structuredClone(two.inputs),
      task: { constant: '정밀 교정' },
      days: { constant: 180 },
    }
    Object.assign(second, {
      kind: 'linked',
      name: '추가 교정 대상 확인',
      ...withLinks(second, [third]),
      human_confirmation: false,
    })
    last.name = '보전 계획 기록'
    last.instructions = '확인한 이력과 점검 결과를 바탕으로 보전 계획을 기록해 주세요.'
  } else {
    doc.stages[0].jobs = [first]
  }
  last.evidence = jig ? second.id : first.id
  return { ...doc, example: which }
}
function ensure(ok, message) {
  if (!ok) throw Error(message)
}
export function promptFields(node, catalog) {
  return linksOf(node).flatMap((c, i) =>
    (pin(catalog, c)?.inputs || []).flatMap((p) =>
      c.inputs[p.name]?.input
        ? [{ p: { ...p, key: p.name, label: i + 1 + '번 ' + p.label }, id: c.inputs[p.name].input }]
        : [],
    ),
  )
}
export function runLinked({ job, previous, catalog, fail, skip, bindings, sampleCall, requestRows }) {
  const prior = compactSteps(previous)
  const problem = firstIssue(job, catalog, prior)
  if (problem) throw Error(problem)
  const sourceMap = new Map()
  for (const prev of previous)
    for (const c of prev.connections || []) sourceMap.set(makeKey(prev.job.id, c.id), c)
  const connections = [],
    requests = []
  let rows = [],
    fields = [],
    blocked = false,
    pending = false
  for (const [index, link] of linksOf(job).entries()) {
    const op = pin(catalog, link),
      api = op.fixture,
      all = project(api)
    const sources = sourcesFor(prior, job, index, catalog)
    const title = connName(link, op)
    fields = columns(api).filter((f) => link.outputs.includes(f.key))
    const branch = {
      id: link.id,
      operation_id: op.id,
      version: op.version,
      name: title,
      source_text: connectionSummary(link, op, sources),
      received: 0,
      count: 0,
      requests: [],
      items: [],
      status: 'succeeded',
      input_labels: Object.fromEntries(op.inputs.map((f) => [f.name, f.label])),
      field_labels: Object.fromEntries(fields.map((f) => [f.key, f.label])),
    }
    let n = 1,
      empty = skip || blocked
    const columnsByInput = {}
    for (const p of op.inputs) {
      const src = link.inputs[p.name]
      if (!src) continue
      if (src.result) {
        const { job_id, connection_id, field, mode } = src.result
        const previousResult = sourceMap.get(makeKey(job_id, connection_id))
        ensure(previousResult, '앞선 작업의 API 결과를 다시 확인하세요.')
        if (previousResult.pending) pending = true
        const selected = previousResult.items
        if (!selected.length) empty = true
        if (mode === 'one')
          ensure(
            selected.length <= 1,
            '한 건만 전달할 수 있습니다. 조건을 좁히거나 한 건씩 반복 조회하세요.',
          )
        if (mode === 'each') n = selected.length
        const values = selected.map((x) => x.row[field])
        ensure(
          values.every((v) => v != null && v !== ''),
          '전달할 값이 없는 항목이 있습니다. 선별 조건을 확인하세요.',
        )
        columnsByInput[p.name] = (i) => (mode === 'batch' ? values : values[mode === 'each' ? i : 0])
      } else {
        const value = src.input ? typed(bindings[src.input], p.type) : src.constant
        if (src.input && !match(value, p.type)) pending = true
        columnsByInput[p.name] = () => value
      }
    }
    if (pending) {
      branch.pending = true
      empty = true
    }
    if (empty) {
      n = 0
      branch.status = 'skipped'
    }
    ensure(requests.length + n <= 100, '한 작업에 100회까지 조회할 수 있습니다. 선별 조건을 좁혀 주세요.')
    rows = []
    for (let i = 0; i < n; i++) {
      const values = Object.fromEntries(Object.entries(columnsByInput).map(([k, fn]) => [k, fn(i)]))
      const key = job.id + '|' + link.id + '|' + (i + 1)
      const failed = fail.has(key),
        raw = failed ? [] : requestRows(api, all, values)
      const req = {
        id: key,
        key,
        index: requests.length + 1,
        values,
        failed,
        from: [],
        url: sampleCall(api, values),
        version: op.version,
        name: title,
        results: [],
      }
      const chosen = raw.filter((r) => screened(link, r.vals))
      for (const item of chosen) {
        const vals = Object.fromEntries(fields.map((f) => [f.key, item.vals[f.key]]))
        const row = { key: key + '>' + item.key, vals, request: key, trail: item.trail, parents: [] }
        rows.push(row)
        req.results.push(row)
        branch.items.push({ id: row.key, row: vals, request_id: key })
      }
      branch.received += raw.length
      branch.count += chosen.length
      requests.push(req)
      branch.requests.push({
        id: key,
        values,
        status: failed ? 'failed' : 'succeeded',
        received: raw.length,
        count: chosen.length,
      })
      if (failed) {
        branch.status = 'failed'
        blocked = true
        break
      }
      ensure(
        connections.reduce((s, c) => s + c.count, 0) + rows.length <= 3000,
        '결과가 3,000행을 넘습니다. 선별 조건을 좁혀 주세요.',
      )
    }
    connections.push(branch)
    sourceMap.set(makeKey(job.id, link.id), branch)
    if (blocked) break
  }
  return { connections, rows, fields, requests, calls: requests.length, pending, skipped: !!skip }
}
