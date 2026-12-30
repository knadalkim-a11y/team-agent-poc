import { requestPath, nameFields, nameColumns } from './address.js'
import { responseOptions } from '../../domain/connections/responseFields.js'
import { rowsFromExample } from '../../domain/connections/preview.js'
import { validKey, fieldName, localService, splitPath } from './parameters.js'
import { typed, valueText } from '../../domain/connections/plan.js'
import { wireValues } from '../../domain/connections/inputs.js'

// A response sample never becomes part of the API's input definition.
export function hydrateParameters(raw, service_id, catalog, previous) {
  const prefix = raw.trim().match(/^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s+/i)
  const method = prefix ? prefix[1].toUpperCase() : previous?.method || 'GET'
  const { path, absolute } = requestPath(raw.trim().slice(prefix?.[0].length || 0))
  const { url, inputs, values } = splitPath(path)
  const known = localService(url, service_id, catalog, method, previous?.id)
  const declared =
    previous?.method === method && previous?.url === url && previous.service_id === service_id
      ? previous.inputs
      : known?.inputs || []
  const fields = declared.map((p) => ({ ...p }))
  for (const p of inputs) {
    if (fields.some((f) => f.in === p.in && (f.wire_name || f.name) === p.name)) continue
    if (known) throw Error('등록된 요청에 ' + p.name + ' 조건이 없습니다. 경로 뒤의 이름을 확인하세요.')
    fields.push(p)
  }
  const args = {}
  for (const f of fields) {
    const wire = f.wire_name || f.name
    if (f.in === 'query' && Object.hasOwn(values, wire)) args[f.name] = typed(values[wire], f.type)
    else if (f.enum?.length === 1) args[f.name] = f.enum[0]
  }
  return {
    method,
    url,
    absolute,
    fields: known?.fields || [],
    result_path: known?.result_path ?? '',
    name: known?.name || '',
    inputs: known ? fields : nameFields(fields),
    values: args,
  }
}
export function resolveParameters(form, args) {
  if (!form.url) throw Error('서비스의 요청 경로를 입력하세요.')
  if (!form.service_id) throw Error('서비스를 선택하세요.')
  if (!form.inputs.every((p) => validKey(p.name) && p.name.trim()))
    throw Error('입력 설정에서 조회 조건 이름을 확인하세요. 키와 비밀번호는 사용할 수 없습니다.')
  if (new Set(form.inputs.map((f) => f.name)).size !== form.inputs.length)
    throw Error('조회 조건 이름이 겹칩니다. 각 항목에 서로 다른 이름을 사용하세요.')
  const miss = form.inputs.find(
    (p) => p.in === 'path' && !form.url.includes('{' + (p.wire_name || p.name) + '}'),
  )
  if (miss) throw Error('경로에서 ' + (miss.wire_name || miss.name) + ' 위치를 확인하세요.')
  const invalid = form.inputs.find(
    (p) => p.enum?.length && args[p.name] && !p.enum.includes(args[p.name]),
  )
  if (invalid) throw Error((invalid.label || invalid.name) + ' 값을 목록에서 다시 선택하세요.')
  return wireValues(form.inputs, args)
}
export function detectResponse(raw, form, catalog) {
  const prior = localService(form.url, form.service_id, catalog, form.method, form.id)
  const prefer = form.result_path ?? prior?.result_path ?? ''
  // The walker uses absolute paths. Older contracts declare columns relative
  // to their result list. A null supplies no type of its own.
  const nullable = new Map()
  for (const f of form.fields?.length ? form.fields : prior?.fields || []) {
    if (!f.nullable) continue
    if (f.path.includes('[]')) nullable.set(f.path, f.type)
    else {
      nullable.set(prefer ? prefer + '.' + f.path : f.path, f.type)
      if (!prefer.includes('[]')) nullable.set((prefer || '$') + '[].' + f.path, f.type)
    }
  }
  let groups = []
  try {
    groups = responseOptions(JSON.stringify(raw), nullable)
  } catch (e) {
    if (
      !(Array.isArray(raw) && raw.length === 0) &&
      !(raw && typeof raw === 'object' && Object.values(raw).some((x) => Array.isArray(x) && !x.length))
    )
      throw e
  }
  // OpenAPI and older published APIs describe "items" + "eqId". The response
  // walker also supports nested lists and returns "items[]" + "items[].eqId".
  // Keep the existing relative contract if the exact single list is present.
  if ((prefer && !prefer.includes('[]')) || (!prefer && Array.isArray(raw) && form.fields?.length)) {
    const absolute = (prefer || '$') + '[]'
    groups = groups.map((group) => {
      if (group.path !== absolute || !group.columns.every((c) => c.path.startsWith(absolute + '.')))
        return group
      return {
        ...group,
        path: prefer,
        columns: group.columns.map((c) => ({ ...c, path: c.path.slice(absolute.length + 1) })),
      }
    })
  }
  const path = groups.find((g) => g.path === prefer)?.path ?? groups[0]?.path ?? prefer ?? ''
  return { raw, groups, path, prior }
}
export function selectResponseFields(observed, path, existing = []) {
  const group = observed.groups.find((g) => g.path === path)
  const map = group?.columns || existing
  const fields = map.map((col) => {
    const keep = existing.find((f) => f.path === col.path)
    const doc = observed.prior?.fields?.find((f) => f.path === col.path)
    const label = keep?.label || doc?.label || fieldName(col)
    return {
      path: col.path,
      type: keep?.type === 'number' && col.type === 'integer' ? 'number' : col.type,
      ...(keep?.nullable || col.nullable ? { nullable: true } : {}),
      label,
      selected: keep?.selected !== false,
      ...(col.root_value ? { root_value: true } : {}),
    }
  })
  let rows = []
  if (group) rows = rowsFromExample({ example: observed.raw, fields, result_path: path })
  return { fields: nameColumns(fields), rows }
}
export function describeInputs(inputs, values) {
  const words = inputs
    .filter((p) => Object.hasOwn(values || {}, p.name))
    .map((p) => {
      const v = values[p.name],
        alias = p.aliases?.find((o) => o.value === v)?.text || p.options?.find((o) => o.id === v)?.name
      const label = p.label || p.name
      return (
        (alias?.includes?.(label) ? '' : label + ' ') +
        (alias && alias !== String(v)
          ? alias.includes(String(v))
            ? alias
            : alias + ' (' + String(v) + ')'
          : valueText(v))
      )
    })
  return words.join(' · ') || '입력 없이 조회'
}
export function sheetMatch(fields, names, prior = {}) {
  // Only explicit name matches are preselected. Never align by array order.
  const used = new Set()
  return Object.fromEntries(
    fields.map((f) => {
      const known = prior[f.path]
      const match = known ?? names.find((n) => [f.label, fieldName(f)].includes(n) && !used.has(n)) ?? ''
      if (match) used.add(match)
      return [f.path, match]
    }),
  )
}
