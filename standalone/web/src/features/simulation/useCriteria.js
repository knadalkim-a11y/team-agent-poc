// Retain the serialization contract for existing version 96 criteria.
function hydrate({ spec, revision, basis, saved_at, reason }) {
  return {
    ...spec,
    revision,
    basis,
    reason,
    created: Date.parse(basis.created_at),
    edited: revision > 1 ? Date.parse(saved_at) : undefined,
    from: basis.published_version
      ? '게시 ' + basis.published_version + '판'
      : '초안 ' + basis.workflow_revision + '판',
  }
}

// Send one compact set of synthetic claims. Neither a run nor the editor's
// transient API samples, notes or attachments belong in this envelope.
export async function writeCriterion(
  bridge,
  workflow,
  row,
  { version, archive = false, reason = '' } = {},
) {
  const { basis, revision = 0, created, edited, from, reason: previous, ...spec } = row
  const item = await bridge.call('criteria', {
    workflow_id: workflow.id,
    workflow_revision: workflow.revision,
    expected_revision: revision,
    criterion_id: row.id,
    action: archive ? 'archive' : 'save',
    published_version: version,
    spec: archive ? undefined : spec,
    reason,
  })
  return archive ? null : hydrate(item)
}
