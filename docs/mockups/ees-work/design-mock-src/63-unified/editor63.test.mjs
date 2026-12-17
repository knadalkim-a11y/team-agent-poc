import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogue, changeTask, manual, opening, primaryPurpose, validate } from './editor.js'
import { actionFor, rolesAt } from './semantics.js'

const resources = catalogue()
const { tasks } = resources

test('switching the execution method keeps the position and its authored intent', () => {
  const authored = {
    ...manual('a'),
    name: '교체 이력 대조',
    description: '설비 대장과 인계서의 교체일을 비교합니다.',
    criterion: '최근 교체일이 일치하면 담당자에게 알립니다.',
    roles: [
      { id: 'equipment', role: '교체 대상' },
      { id: 'jig', role: '함께 점검할 지그' },
    ],
    action: 'assess',
    deps: ['before'],
  }
  const api = changeTask(authored, tasks.alarm)
  const second = changeTask(api, tasks.equipment)
  assert.deepEqual(changeTask(second, null), authored)
  assert.equal(second.api, 'equipment')
  assert.deepEqual(Object.keys(second.inputs), Object.keys(tasks.equipment.operation.inputs))
  assert.notEqual(api.inputs, second.inputs)
  const edited = {
    ...second,
    name: '교체일 확인',
    action: 'confirm',
    criterion: '공정 담당자에게 결과를 공유합니다.',
  }
  const manualAgain = changeTask(edited, null)
  assert.deepEqual(manualAgain, {
    ...authored,
    name: edited.name,
    action: 'confirm',
    criterion: edited.criterion,
  })
})

test('empty API placements use tool examples, while reselecting a tool preserves input bindings', () => {
  const seeded = changeTask(manual('new'), tasks.alarm)
  assert.equal(seeded.name, tasks.alarm.name)
  assert.equal(seeded.criterion, tasks.alarm.rule)
  const job = opening('draft', true).stages[1].jobs[1]
  const binding = job.inputs.equipmentId
  assert.equal(binding.kind, 'result')
  assert.deepEqual(changeTask(job, tasks.alarm).inputs.equipmentId, binding)
})

test('purpose changes keep additional uses without duplicate primary purposes', () => {
  const p = opening()
  p.purposes = ['setup', 'ops']
  assert.deepEqual(primaryPurpose(p, 'ops'), { category: 'ops', purposes: ['ops', 'setup'] })
  assert.deepEqual(primaryPurpose(p, 'incident'), { category: 'incident', purposes: ['incident', 'ops'] })
  for (const purposes of [['setup', 'ops', 'ops'], ['ops'], ['setup', 'unexpected']]) {
    assert.equal(validate({ ...p, purposes }, resources).plan, null)
  }
  assert.ok(validate(p, resources).plan)
})

test('manual and API positions express the same action and independent, checked roles', () => {
  const p = opening()
  const j = p.stages[0].jobs[0]
  j.roles = [
    { id: 'jig', role: '점검 대상' },
    { id: 'jig', role: '기준 지그' },
  ]
  j.action = 'assess'
  for (const job of [j, changeTask(j, tasks.equipment)]) {
    p.stages[0].jobs[0] = job
    const result = validate(p, resources)
    assert.ok(result.plan, JSON.stringify(result.issues))
    const place = result.plan.places[0]
    assert.equal(actionFor(place), 'assess')
    assert.deepEqual(
      rolesAt(place).map(({ id, role }) => ({ id, role })),
      j.roles,
    )
  }
  const job = p.stages[0].jobs[0]
  for (const role of ['  ', '점검 대상 ']) {
    job.roles[1].role = role
    assert.equal(validate(p, resources).issues[0].id, j.id)
  }
  job.roles = []
  job.action = 'invalid'
  assert.equal(validate(p, resources).plan, null)
  job.action = undefined
  assert.deepEqual(rolesAt(validate(p, resources).plan.places[0]), [])
})

test('revision drafts retain inherited roles and never auto-confirm proposals on a tool change', () => {
  const p = opening('shift')
  const place = validate(p, resources).plan.local.get('alert')
  assert.deepEqual(
    rolesAt(place).map((r) => r.role),
    ['인계 판단 근거'],
  )
  assert.deepEqual(changeTask(place.job, null).roles, place.job.roles)
  const draft = opening('work044')
  const inherited = draft.stages[0].jobs[0]
  assert.equal(inherited.roles[0].status, 'candidate')
  assert.equal(rolesAt({ proc: draft, job: changeTask(inherited, tasks.alarm) })[0].status, 'candidate')
})
