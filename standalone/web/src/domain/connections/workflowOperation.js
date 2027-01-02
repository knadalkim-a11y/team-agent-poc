// A tool keeps its full schema for testing and later editing. A workflow only
// sees the published outputs of that particular version. Older tools have
// no flags, so their existing links and labels stay as they were.
export function responseRule(op, field, index) {
  // @file/N is an immutable rule index. A hidden earlier rule leaves a gap.
  const match = /^@file\/(\d+)$/.exec(field.path)
  return op.response_files?.[match ? Number(match[1]) : index]
}

const hidden = (f) => f?.workflow_hidden === true

export function workflowFiles(op) {
  const files = op?.file_outputs || []
  const hiddenFile = (f, i) => hidden(f) || hidden(responseRule(op, f, i))
  return files.some(hiddenFile) ? files.filter((f, i) => !hiddenFile(f, i)) : files
}

export function workflowOperation(op) {
  if (!op) return op
  const filterFields = op.fields?.some(hidden)
  const files = workflowFiles(op)
  const filterFiles = op.file_outputs && op.file_outputs !== files
  if (!filterFields && !filterFiles) return op
  return {
    ...op,
    ...(filterFields && { fields: op.fields.filter((f) => !hidden(f)) }),
    ...(filterFiles && { file_outputs: files }),
  }
}

// A tool can be attached directly after registration without ever opening
// the editor catalog. Use the same defaults on both entry paths.
export function workflowOutputs(op) {
  const { fields, file_outputs } = workflowOperation(op)
  return {
    outputs: fields.map((f) => f.path),
    ...(file_outputs?.length ? { file_outputs: file_outputs.map((f) => f.path) } : {}),
  }
}
