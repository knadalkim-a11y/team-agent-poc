import { joinIssue, linksOf, pin, connName, screened, readMethod, nullableBody } from './plan.js'

// Never call an endpoint from the editor. Preview only examples with explicit,
// reproducible input semantics. Omit a count when a runtime value is missing.
const read = (row, key, keepMissing = false) => {
  if (!key) return row
  for (const part of key.split('.')) {
    if (!row || !Object.hasOwn(row, part)) {
      if (keepMissing) return undefined
      throw Error()
    }
    row = row[part]
  }
  return row
}
// A path can point to a single object. Also recognize older list paths
// with no [] marker when a saved sample is available.
export function listResult(op) {
  const path = op?.result_path || ''
  return path.includes('[]') || Array.isArray(read(op?.example, path, true))
}
export const returnsMany = (call) =>
  listResult(call?.op) ||
  Object.values(call?.l?.inputs || {}).some((v) => (v.result || v.table)?.mode === 'each')

// For authoring only, a missing leaf can stay blank in its original row
// so the branch validator can point to it. A missing list path still fails.
export function rowsFromExample(op, { keepMissing = false } = {}) {
  if (op.example == null) throw Error()
  const path = op.result_path || ''
  let list = [{ row: op.example, parents: new Map() }],
    prefix = ''
  for (const part of path ? path.split('.') : []) {
    prefix = prefix ? prefix + '.' + part : part
    if (!part.endsWith('[]')) {
      list = list.map(({ row, parents }) => ({ row: read(row, part), parents }))
      continue
    }
    const next = []
    for (const { row, parents } of list) {
      const values = prefix === '$[]' ? row : read(row, part.slice(0, -2))
      if (!Array.isArray(values) || values.length + next.length > 500) throw Error()
      for (const value of values)
        next.push({ row: value, parents: new Map([...parents, [prefix, value]]) })
    }
    list = next
  }
  if (!path.includes('[]') && Array.isArray(list[0]?.row))
    list = list[0].row.map((row) => ({ row, parents: new Map() }))
  if (list.length > 500) throw Error()
  return list.map(({ row, parents }) =>
    Object.fromEntries(
      op.fields.map((f) => {
        const p = f.path.lastIndexOf('[]')
        if (p === -1) return [f.path, f.root_value ? row : read(row, f.path, keepMissing)]
        const owner = f.path.slice(0, p + 2)
        if (!parents.has(owner)) throw Error()
        return [f.path, read(parents.get(owner), f.path.slice(p + 3), keepMissing)]
      }),
    ),
  )
}
function matchExample(row, values, op) {
  return Object.entries(values).every(([key, value]) => {
    const rule = op.inputs.find((p) => p.name === key)?.sample_match
    if (!rule) throw Error()
    const cell = row[rule.field]
    if (rule.as_of) {
      const days = (Date.parse(rule.as_of) - Date.parse(cell)) / 86400000
      if (!Number.isFinite(days)) throw Error()
      return days >= 0 && days <= value
    }
    return Array.isArray(value) ? value.includes(cell) : cell === value
  })
}
function tupleValue(value) {
  if (Array.isArray(value)) return value.map(tupleValue)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, tupleValue(value[key])]),
    )
  return value
}
export function joinedValue(p, source, lookup) {
  const issue = joinIssue(p, source)
  if (issue) throw Error(issue)
  const text = source.join
    .map((part) => {
      if (Object.hasOwn(part, 'constant')) return part.constant
      const items = lookup(part)?.items
      if (items?.length !== 1) throw Error('텍스트로 합칠 앞 작업의 결과는 한 건이어야 합니다.')
      const value = items[0].row[part.field]
      if (!['string', 'boolean', 'number'].includes(typeof value) || !String(value).trim())
        throw Error('텍스트로 합칠 값이 없거나 형식이 다릅니다.')
      return String(value)
    })
    .join(source.separator)
  if (text.includes('[가림]') || text.includes('\0')) throw Error('가려진 값은 합칠 수 없습니다.')
  return text
}

// Pair multiple fields by their source row, never by Cartesian product.
export function repeatPlan(link, lookup) {
  const refs = Object.values(link.inputs)
    .map((v) => v.result)
    .filter((r) => r?.mode === 'each')
  if (
    !refs.length ||
    refs.some((r) => r.job_id !== refs[0].job_id || r.connection_id !== refs[0].connection_id)
  )
    return null
  const data = lookup(refs[0])
  if (!data) return null
  const groups = new Map()
  for (const [index, item] of data.items.entries()) {
    const tuple = refs.map((r) => item.row[r.field])
    if (tuple.some((x) => x == null || x === '')) return null
    const key = JSON.stringify(tuple.map(tupleValue))
    if (!groups.has(key)) groups.set(key, { tuple, indexes: [] })
    groups.get(key).indexes.push(index)
  }
  return { refs, groups: [...groups.values()], total: data.items.length, unique: groups.size }
}

export function argumentsFor(inputs, lookup, remainder, per = 'row', fields = []) {
  const args = [],
    fixed = new Map(),
    repeat = new Map()
  let source = null,
    size = 1,
    empty = false
  for (const [name, v] of Object.entries(inputs)) {
    if (Object.hasOwn(v, 'join')) {
      fixed.set(
        name,
        joinedValue(
          fields.find((p) => p.name === name),
          v,
          lookup,
        ),
      )
      continue
    }
    if (Object.hasOwn(v, 'constant')) {
      if (v.constant === '' || v.constant === undefined) throw Error()
      if (v.constant === null && !fields.some((p) => p.name === name && nullableBody(p))) throw Error()
      fixed.set(name, v.constant)
      continue
    }
    const ref = v.result
    if (!ref) throw Error()
    const data = lookup(ref)
    const values = data.items.map((r) => r.row[ref.field])
    if (!values.length) {
      empty = true
      continue
    }
    if (values.some((x) => x == null || x === '')) throw Error()
    if (ref.mode === 'one') {
      if (values.length !== 1) throw Error()
      fixed.set(name, values[0])
    } else if (ref.mode === 'batch') fixed.set(name, values)
    else {
      if (source && source !== data) throw Error()
      source = data
      size = values.length
      repeat.set(name, values)
    }
  }
  if (empty) size = 0
  const indexes =
    per === 'unique' && size ? repeatPlan({ inputs }, lookup)?.groups.map((g) => g.indexes[0]) : null
  if ((indexes?.length ?? size) > remainder)
    throw Error('한 작업에서 100회까지 조회할 수 있습니다. 선별 조건을 좁혀 주세요.')
  for (const i of indexes ?? Array.from({ length: size }, (_, n) => n))
    args.push(Object.fromEntries([...fixed, ...[...repeat].map(([key, values]) => [key, values[i]])]))
  return args
}
function project(link, op, lookup, remainder) {
  if (!readMethod(op) || op.inputs.some((p) => p.required && !Object.hasOwn(link.inputs, p.name)))
    throw Error()
  for (const name of Object.keys(link.inputs)) {
    if (!op.inputs.find((i) => i.name === name)?.sample_match) throw Error()
  }
  const args = argumentsFor(link.inputs, lookup, remainder, link.per, op.inputs)
  const rows = rowsFromExample(op)
  const result = {
    id: link.id,
    name: connName(link, op),
    status: args.length ? 'succeeded' : 'skipped',
    received: 0,
    count: 0,
    requests: [],
    items: [],
    field_labels: Object.fromEntries(
      op.fields.filter((f) => link.outputs.includes(f.path)).map((f) => [f.path, f.label]),
    ),
    input_labels: Object.fromEntries(op.inputs.map((p) => [p.name, p.label])),
  }
  for (const [index, values] of args.entries()) {
    const id = 'call-' + index
    const received = rows.filter((r) => matchExample(r, values, op))
    const kept = received.filter((r) => screened(link, r))
    result.received += received.length
    result.count += kept.length
    if (result.count > 1000) throw Error()
    for (const row of kept)
      result.items.push({
        id: 'example-' + result.items.length,
        request_id: id,
        row: Object.fromEntries(link.outputs.map((k) => [k, row[k]])),
      })
    result.requests.push({
      id,
      values,
      status: 'succeeded',
      received: received.length,
      count: kept.length,
    })
  }
  return result
}
export function previewTask(steps, node, ops, links = linksOf(node)) {
  const available = new Map()
  const current = []
  let budget = 100
  for (const step of steps) {
    const focus = step.node.id === node.id
    const results = new Map()
    available.set(step.node.id, results)
    for (const link of focus ? links : linksOf(step.node)) {
      try {
        const data = project(
          link,
          pin(ops, link),
          (r) => available.get(r.job_id)?.get(r.connection_id),
          budget,
        )
        budget -= data.requests.length
        results.set(link.id, data)
        if (focus) current.push(data)
      } catch {
        /* An unconfigured example cannot assert a call count. */
      }
    }
    if (focus) break
    budget = 100
  }
  return current
}
