import assert from 'node:assert/strict'
import test from 'node:test'
import { bind, bindReview, formerConnection } from '../src/features/procedures/actions.js'
import { hrefFor, parseLocation } from '../src/app/routes.js'

test('restore identifiers and view without leaking an input, query, or private trial', () => {
  for (const route of [
    { space: 'map', view: 'connections', id: 'w:1', version: 3, stage: 'stage', job: 'j', detail: false },
    { space: 'records', run: 'run-1', attempt: 'a1', diagram: true },
    { space: 'tools', tool: 'one', tab: 'spec' },
    { space: 'tools', tool: 'one', id: 'flow', version: 1, job: 'check~second', tab: 'uses' },
    { space: 'guide', id: 'p', job: 'check', reader: true, version: 10 },
  ]) {
    const url = hrefFor({
      ...route,
      filter: { query: 'sensitive text' },
      tryWindow: 'sensitive',
      value: 'sensitive',
    })
    assert.doesNotMatch(url, /sensitive|filter|tryWindow/)
    assert.deepEqual(parseLocation(new URL(url, 'https://example.test')), route)
  }
})

test('untrusted links cannot open write commands or inject an invalid screen', () => {
  assert.deepEqual(
    parseLocation({ pathname: '/map', search: '?view=unknown&run=hidden&v=-1&job=../blocked' }),
    { space: 'map', view: 'all' },
  )
  for (const pathname of ['/', '/anything']) {
    const route = parseLocation({ pathname, search: '?action=start_run&screen=edit&job=x&run=y' })
    assert.deepEqual(route, { space: 'guide' })
    assert.equal(hrefFor(route), '/procedures')
  }
  assert.equal(parseLocation({ pathname: '/tools', search: '?tab=__proto__' }).tab, 'uses')
  for (const job of ['check~', 'check~x~y', 'check~../blocked']) {
    assert.equal(parseLocation({ pathname: '/tools', search: '?job=' + job }).job, undefined)
  }
})

test('relinking an incompatible tool changes a draft, keeps its id and preserves ordinary fields', () => {
  const version = {
    id: 'one',
    type: 'j',
    mode: 'tool',
    instructions: '점검',
    deps: ['prior'],
    approval_count: 1,
    tool_reference: { id: 'source' },
    effect_criterion: { check: 'previous' },
    skills: ['historical'],
    shared_tool_id: 'tool',
    execution: { reference: 'tool' },
    inputs: [
      { id: 'ordinary', type: 'number' },
      { id: 'options', type: 'single', options_source: 'tool', options_query: {} },
    ],
  }
  const draft = structuredClone(version)
  assert.equal(formerConnection(draft), true)
  bind(draft, { id: 'fresh', version: 2, method: 'GET', inputs: [], fields: [] })
  assert.equal(formerConnection(draft), false)
  assert.equal(draft.api_binding.operation_id, 'fresh')
  assert.equal(draft.id, version.id)
  assert.deepEqual(draft.deps, version.deps)
  assert.deepEqual(draft.inputs, [
    { id: 'ordinary', type: 'number' },
    { id: 'options', type: 'text' },
  ])
  for (const key of [
    'shared_tool_id',
    'tool_reference',
    'skills',
    'effect_criterion',
    'approval_count',
    'execution',
  ]) {
    assert.ok(!(key in draft))
    assert.ok(key in version)
  }
  bindReview(draft)
  assert.equal(draft.result_block, 'ai_review')
  assert.equal(draft.human_confirmation, true)
  assert.ok(!draft.api_binding)
  bind(draft, null)
  assert.equal(draft.mode, 'human')
})

test('switching a mutation to another mutation retains all required approvers', () => {
  const node = {
    approval_count: 2,
    effect_criterion: { check: 'old' },
    result_block: 'change_request',
    api_binding: { operation_id: 'a', version: 1, inputs: {}, outputs: [] },
  }
  const op = { id: 'b', version: 2, method: 'PATCH', inputs: [], fields: [] }
  bind(node, op)
  assert.equal(node.approval_count, 2)
  assert.equal(node.effect_criterion, undefined)
  assert.equal(node.result_block, 'change_request')
  bind(node, { ...op, id: 'c', method: 'GET' })
  assert.equal(node.approval_count, undefined)
})
