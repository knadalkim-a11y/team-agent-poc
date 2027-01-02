import { addJsonFile114, bodyPatch109, format109, octets109, switchBody109 } from './bodyDraft109.js'
import { changeMember114, fieldRows109, optionalInput114, readJson109 } from './jsonBody109.js'
import { safe101 } from './http101.js'
import { blockText106, blocked108 } from './safe109.js'
import { ruleFromField114, pathLabel } from './responseFiles113.js'
import {
  changeEntry115,
  changePart115,
  inputText115,
  jsonValue115,
  metadata115,
  labelInputs115,
  withVisibility115,
} from './rows115.js'

export const types114 = { string: '문자', integer: '정수', number: '숫자', boolean: '예/아니요' }
export const jsonMode114 = (d) =>
  ['POST', 'PUT', 'PATCH', 'DELETE'].includes(d.method) &&
  ['json', 'none'].includes(format109(d.bodyType)) &&
  !d.bodyItems[0]?.legacy
const signature = (input) => ({
  label: input.label,
  required: !!input.required,
  base64: !!input.base64,
  array: input.type === 'array',
  type:
    input.type === 'array' ? input.constraints?.items?.type || input.itemType || 'string' : input.type,
})
const scalar = (row) => ({
  type: row.array ? 'array' : row.type,
  label: row.label?.trim() || row.key,
  required: row.required,
  ...(row.base64 && { base64: true }),
})
const renameKey = (key, old, rows) => {
  if (!safe101(key) || !/^[\w가-힣.-]{1,120}$/.test(key) || /^x-user-proof$/i.test(key))
    throw Error('인증 정보나 특수문자가 없는 항목 키를 입력하세요.')
  if (old !== key && rows.some((r) => r.key === key)) throw Error('같은 이름의 항목이 있습니다.')
}
const defaultKey = (prefix, rows) => {
  let n = 1
  while (rows.some((r) => r.key === prefix + n)) n++
  return prefix + n
}

export function source114(row) {
  if (row.field?.absent && !row.field.required) return 'omit'
  if (row.file) return 'file'
  return row.field?.source || row.source || 'user'
}

export function sourceOptions114(row) {
  if (row.entry?.type === 'query' && !row.locked) {
    const choices = ['user']
    if (!row.array && !row.base64) choices.push('fixed')
    if (!row.required && !row.base64) choices.push('omit')
    return choices.length > 1 ? choices : []
  }
  if (row.bodyItem?.type === 'text' && !row.file) {
    const choices = ['user', 'prior', 'fixed']
    if (!row.required && row.bodyItem.key) choices.push('omit')
    return choices
  }
  const f = row.field
  if (f?.type === 'array' && f.required === false && !row.file && !f.base64 && !row.locked)
    return ['user', 'prior', 'omit']
  if (!f || row.file || f.file || f.base64 || !Object.hasOwn(types114, f.type)) return []
  const choices = ['user', 'prior', 'fixed']
  if (f.required === false && typeof f.path.at(-1) === 'string') choices.push('omit')
  return choices
}

export function workflowRows114(rows) {
  // The HTTP runner accepts all attached files through one array input.
  const order = (r) =>
    r.entry ? -1 : r.location === '헤더' ? Number.MAX_SAFE_INTEGER : (r.field?.start ?? 0)
  const connected = rows
    .filter((r) => ['user', 'prior', 'file'].includes(source114(r)))
    .sort((a, b) => order(a) - order(b))
  const files = connected.filter((r) => r.file)
  if (!files.length) return connected
  const file = files.length === 1 ? files[0] : { ...files[0], label: '첨부 파일', array: true }
  return [{ ...file, required: true }, ...connected.filter((r) => !r.file)]
}

function valuesByPath115(f) {
  if (!f.value || !f.links?.length) return new Map()
  try {
    const fields = f.specRows ? fieldRows109(f) : readJson109(f.value, f.links)
    return new Map(fields.map((r) => [r.id, inputText115(r)]))
  } catch {
    // Invalid JSON stays editable in the advanced request composer.
    return new Map()
  }
}

function groupFiles115(rows) {
  const files = rows.filter((r) => r.file)
  if (files.length > 1)
    for (const r of files) {
      r.label = r.key
      r.groupedFile = true
    }
  return rows
}

export function requestRows114(draft, info) {
  const fileLabel = draft.fileLabel114 || (draft.fileTitleEdited ? '' : undefined)
  const entries =
    info?.entries ||
    draft.query114.map((input) => ({
      input,
      added: true,
      key: input.wire_name,
      variable: !draft.queryMode115?.[input.wire_name],
      omitted115: draft.queryMode115?.[input.wire_name] === 'omit',
      value: draft.fills?.[input.wire_name] || '',
      type: 'query',
    }))
  const rows = entries.map((e) => ({
    ...signature(e.input || { type: 'string', label: e.label, required: true }),
    key: e.key,
    value: e.value,
    source: e.omitted115 ? 'omit' : e.variable ? (e.input?.prior ? 'prior' : 'user') : 'fixed',
    entry: e,
    location: e.type === 'path' ? '경로' : '쿼리',
    fixedKey: !e.added,
    locked:
      e.input &&
      ((!types114[e.input.type] && e.input.type !== 'array') ||
        (!!e.input.constraints &&
          (!e.input.constraints.items ||
            Object.keys(e.input.constraints).length > 1 ||
            Object.keys(e.input.constraints.items).length > 1)) ||
        !!e.input.enum),
  }))
  for (const h of draft.headers || []) {
    if (h.variable && h.key.trim())
      rows.push({
        ...signature(h.definition || { type: 'string', label: h.key, required: true }),
        key: h.key,
        value: h.value,
        header: h,
        locked: true,
        location: '헤더',
      })
  }
  if (!jsonMode114(draft)) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(draft.method)) return rows
    for (const f of draft.bodyItems) {
      if (f.type === 'file')
        rows.push({
          key: f.key || 'file',
          type: f.content_type || octets109,
          file: true,
          required: true,
          locked: true,
          label: fileLabel ?? (f.alias || f.key || '파일'),
          bodyItem: f,
          location: '파일',
        })
      else if (f.type === 'text')
        rows.push({
          key: f.key || 'body',
          type: 'string',
          required: !f.optional,
          locked: true,
          label: f.alias ?? (f.key || '본문'),
          value: f.value,
          bodyItem: f,
          source: f.variable
            ? f.source === 'prior'
              ? 'prior'
              : 'user'
            : f.optional && !f.value && f.source !== 'fixed'
              ? 'omit'
              : 'fixed',
          location: '바디',
        })
      else {
        const values = valuesByPath115(f)
        for (const l of f.links || [])
          rows.push({
            ...signature(l.field || l),
            value: values.get(JSON.stringify(l.path)),
            key: pathLabel(l.path),
            bodyItem: f,
            link: l,
            locked: true,
            label: l.alias ?? pathLabel(l.path),
            source: l.source,
            location: '바디',
          })
      }
    }
    return groupFiles115(rows)
  }
  const doc = draft.bodyItems[0]
  if (!doc?.value?.trim()) return rows
  const fields = doc.specRows ? fieldRows109(doc) : readJson109(doc.value, doc.links)
  for (const f of fields) {
    const file = f.source === 'file' || (f.absent && f.file)
    const path = f.fileObject ? f.path.slice(0, -1) : f.path
    if (file && f.fileCount && path.at(-1) > 0) continue
    const keys = file && f.fileCount ? path.slice(0, -1) : path
    const key = pathLabel(keys)
    const nested = keys.length !== 1 || typeof keys[0] !== 'string' || !!f.savedSlot
    const required =
      file && f.fileCount
        ? !f.optionalParents.some((p) => p.length === keys.length)
        : f.required !== false && !optionalInput114(f)
    rows.push({
      ...signature(f),
      key,
      field: f,
      required,
      file,
      location: 'JSON',
      value: inputText115(f),
      label: file ? (fileLabel ?? f.alias ?? key) : (doc.aliases115?.[f.id] ?? f.alias ?? f.label ?? key),
      locked: nested || (!file && !types114[f.type] && f.type !== 'array'),
      ...(file && {
        type: f.mediaType || octets109,
        array: !!f.fileCount,
        fileObject: !!f.fileObject,
        base64: true,
      }),
    })
  }
  return groupFiles115(rows)
}

export function responseRows114(draft, result) {
  const detected = !draft.contract114 && result?.fields?.length ? result.fields : draft.output114
  const rules = (draft.responseFiles || []).map((rule, index) => {
    const fileObject = rule.path?.at(-1) === 'contentBase64' && rule.name_path?.at(-1) === 'name'
    const path = fileObject ? rule.path.slice(0, -1) : rule.path || []
    const array = path.at(-1) === '*'
    const base = array ? path.slice(0, -1) : path
    const key = base.length ? pathLabel(base) : rule.kind === 'base64' ? '$' : pathLabel()
    return {
      key,
      rule,
      index,
      include: rule.workflow_hidden !== true,
      file: true,
      array,
      base64: rule.kind === 'base64',
      fileObject,
      type: rule.media_type || octets109,
      label: rule.label ?? key,
      required: !!rule.required,
      locked:
        rule.kind !== 'base64' ||
        base.includes('*') ||
        base.some((k) => typeof k !== 'string' || k.includes('.')),
      nameKey: fileObject ? '' : rule.name_path?.at(-1) || '',
    }
  })
  const fields = detected
    .filter(
      (f) =>
        !rules.some(
          (r) => f.path === r.key || f.path.startsWith(r.key + '.') || f.path.startsWith(r.key + '[]'),
        ),
    )
    .map((input) => {
      const previous = draft.output114.find((f) => f.path === input.path)
      if (previous?.workflow_hidden) input = { ...input, workflow_hidden: true }
      return {
        ...signature(input),
        key: input.path,
        input,
        include: input.workflow_hidden !== true,
        autoFile: draft.autoFiles115?.includes(input.path),
        locked:
          input.path.includes('[]') ||
          input.root_value ||
          (!types114[input.type] && input.type !== 'array'),
      }
    })
  return [...fields, ...rules]
}

export function changeRequest114(draft, rows, row, patch) {
  if (patch.source && patch.source === source114(row)) return {}
  if (patch.source && !sourceOptions114(row).includes(patch.source))
    throw Error('요청 항목의 연결 방식을 확인하세요.')
  if ('label' in patch && blocked108(patch.label)) throw Error(blockText106)
  const inline = row && Object.keys(patch).every((k) => ['source', 'value', 'label'].includes(k))
  if (inline && row.file && 'label' in patch) return { fileLabel114: patch.label, fileTitleEdited: true }
  if (inline && row.entry) return changeEntry115(draft, row, patch)
  if (inline && row.header)
    return {
      headers: draft.headers.map((h) =>
        h !== row.header
          ? h
          : {
              ...h,
              ...('value' in patch && { value: patch.value }),
              ...('label' in patch && {
                definition: {
                  ...(h.definition || {
                    in: 'header',
                    type: 'string',
                    name: h.input || 'header_' + h.key,
                    wire_name: h.key,
                    required: !h.optional,
                  }),
                  label: patch.label,
                },
              }),
            },
      ),
    }
  if (inline && row.bodyItem) return changePart115(draft, row, patch)
  if (inline && row.field && !row.file) {
    const doc = draft.bodyItems[0]
    const field = jsonValue115(doc, row, patch)
    return bodyPatch109([field], 'json', draft.bodyMode)
  }
  const fresh = !row
  if (fresh) row = { key: defaultKey('input', rows), label: '', required: true, type: 'string' }
  const next = { ...row, ...patch }
  if (patch.key && !Object.hasOwn(patch, 'label') && row.label === row.key) next.label = patch.key
  if (!patch.remove) {
    renameKey(next.key, row.key, rows)
    if (blocked108(next.label)) throw Error(blockText106)
  }
  if (row.entry || (fresh && !jsonMode114(draft))) {
    if (
      !fresh &&
      !patch.remove &&
      ((source114(row) === 'omit' && (next.required || next.base64)) ||
        (source114(row) === 'fixed' && (next.array || next.base64)))
    )
      throw Error('항목을 작업 입력으로 바꾼 뒤 형식을 변경하세요.')
    const previous = row.entry?.input || {}
    const { base64, ...prior } = previous
    const input = {
      ...prior,
      ...scalar(next),
      label: next.label || next.key,
      name: row.entry?.added || fresh ? next.key : prior.name || next.key,
      wire_name: next.key,
      in: row.entry?.type || 'query',
    }
    if (next.array) input.constraints = { items: { type: next.type } }
    else delete input.constraints
    if (!row.entry?.added && !fresh) {
      return {
        addressInputs: [...draft.addressInputs.filter((p) => p.wire_name !== row.key), input],
        separate: next.required ? draft.separate : [...new Set([...draft.separate, row.key])],
      }
    }
    const query114 = fresh
      ? [...draft.query114, input]
      : patch.remove
        ? draft.query114.filter((p) => p !== previous)
        : draft.query114.map((p) => (p === previous ? input : p))
    const fills = { ...draft.fills }
    if (!fresh && (patch.remove || row.key !== next.key)) {
      if (!patch.remove && Object.hasOwn(fills, row.key)) fills[next.key] = fills[row.key]
      delete fills[row.key]
    }
    const queryMode115 = { ...draft.queryMode115 }
    if (!fresh && (patch.remove || row.key !== next.key)) {
      if (!patch.remove && queryMode115[row.key]) queryMode115[next.key] = queryMode115[row.key]
      delete queryMode115[row.key]
    }
    return { query114, fills, queryMode115 }
  }
  const doc = draft.bodyItems[0] || switchBody109(draft, 'json').bodyItems[0]
  const removal =
    patch.remove ||
    row.file !== next.file ||
    (row.file && (next.array !== row.array || next.fileObject !== row.fileObject))
  const field = removal ? changeMember114(doc, row.key, null) : doc
  if (patch.remove) return bodyPatch109([field], 'json', 'manual')
  if (next.file && removal) {
    const data = addJsonFile114(
      { ...draft, ...bodyPatch109([field], 'json', 'manual') },
      { ...next, mediaType: next.type },
    )
    return { ...data, fileLabel114: rows.some((r) => r !== row && r.file) ? '' : next.label || next.key }
  }
  const source = row.field && !removal ? source114(row) : 'user'
  if (source === 'omit' && next.required)
    throw Error('필수 항목으로 바꾸려면 먼저 연결 방식을 선택하세요.')
  if (['fixed', 'omit'].includes(source) && (next.array || next.base64))
    throw Error('배열이나 Base64를 설정하려면 먼저 사용자 입력 또는 이전 작업 결과를 선택하세요.')
  const updated = changeMember114(field, fresh || removal ? undefined : row.key, next.key, {
    ...next,
    source,
    mediaType: next.type,
    itemType: next.array ? next.type : undefined,
    type: next.array ? 'array' : next.type,
    reset: row.type !== next.type || row.array !== next.array,
  })
  return {
    ...bodyPatch109([updated], 'json', 'manual'),
    ...(next.file && !next.groupedFile && { fileLabel114: next.label }),
  }
}

export function changeResponse114(rows, row, patch) {
  const next = {
    ...(row || { key: defaultKey('output', rows), label: '', type: 'string', required: false }),
    ...patch,
  }
  if (patch.key && !Object.hasOwn(patch, 'label') && row?.label === row?.key) next.label = patch.key
  if (row && Object.keys(patch).every((k) => k === 'include' || k === 'label')) {
    if (blocked108(next.label)) throw Error(blockText106)
    return presentRows115(rows, (r) => (r === row ? next : r), 'include' in patch)
  }
  if (!patch.remove) {
    if (next.key !== '$' || !row?.file) renameKey(next.key, row?.key, rows)
    if (blocked108(next.label)) throw Error(blockText106)
  }
  const updated = !row
    ? [...rows, next]
    : patch.remove
      ? rows.filter((r) => r !== row)
      : rows.map((r) => (r === row ? next : r))
  const responseFiles = updated
    .filter((r) => r.file)
    .map((r) => {
      if (r !== next) return r.rule
      const rule = ruleFromField114({ ...r, kind: 'base64', mediaType: r.type })
      return withVisibility115(
        { ...rule, label: r.label.trim() || r.key, required: r.required },
        r.include,
      )
    })
  const output114 = updated
    .filter((r) => !r.file)
    .map((r) => {
      if (r !== next) return r.input
      const { base64, ...prior } = r.input || {}
      return withVisibility115(
        { ...prior, path: r.key, ...scalar(r), ...(r.array && { itemType: r.type }) },
        r.include,
      )
    })
  if (responseFiles.length > 12) throw Error('응답 파일은 12개까지 설정할 수 있습니다.')
  return { output114, responseFiles, contract114: true, offeredFiles: [] }
}

export function registeredFields114(draft, result) {
  // A discovered file supersedes its scalar path. Retain hidden columns for future edits.
  if (draft.contract114)
    return responseRows114(draft, result)
      .filter((row) => !row.file)
      .map(({ input: { itemType, ...field } }) => field)
  return result.op.fields.map((field) => {
    const old = draft.output114.find((f) => f.path === field.path)
    if (!old) return field
    return {
      ...field,
      ...(old.workflow_hidden && { workflow_hidden: true }),
      ...(old.base64 && { base64: true }),
      ...(old.required != null && { required: old.required }),
    }
  })
}

// Presentation-only edits must preserve the full inferred schema, file decoding
// details, and trial inspection. Rebuilding a file rule would lose custom paths.
function presentRows115(rows, edit, visibility = true) {
  const autoFiles115 = [],
    output114 = [],
    responseFiles = []
  for (const row of rows) {
    const target = row.file ? responseFiles : output114
    const source = row.file ? row.rule : row.input
    const next = edit(row)
    if (row.autoFile && (!visibility || next === row)) autoFiles115.push(row.key)
    if (next === row) {
      target.push(source)
      continue
    }
    const item = 'label' in next && next.label !== row.label ? { ...source, label: next.label } : source
    target.push(withVisibility115(item, next.include))
  }
  return { output114, responseFiles, contract114: true, autoFiles115 }
}

export function changeIncludes115(rows, visibleRows, include) {
  const visible = new Set(visibleRows)
  return presentRows115(rows, (r) => (visible.has(r) ? { ...r, include } : r))
}

export function applyPresentation115(api, draft, info, result) {
  const rows = requestRows114(draft, info)
  const outputs = responseRows114(draft, result)
  const fields = outputs.filter((r) => !r.file)
  const updated = {
    ...api,
    inputs: labelInputs115(api, rows),
    fields: api.fields.map((f) => {
      const row = fields.find((r) => r.key === f.path)
      return row ? withVisibility115({ ...f, label: row.label?.trim() || f.label }, row.include) : f
    }),
  }
  if (draft.responseFiles?.length || api.response_files?.length)
    updated.response_files = (draft.responseFiles || []).map(({ label, ...rule }) =>
      label?.trim() ? { ...rule, label: label.trim() } : rule,
    )
  if (api.request_settings) updated.omitted_inputs = metadata115(rows)
  return updated
}
