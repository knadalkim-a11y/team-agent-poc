// Drafts are separate from published aliases. Moving a row never changes its identifier.
import { knowledge as k, address } from './knowledge.js'
import { indexPlan, stamp } from './plans.js'
import { actionNames, compatibility, rolesAt, subjectEvidence } from './semantics.js'
import { newRegistration } from './model/draft.js'
import { categories } from './model/plant.js'
import { AREAS, flatten } from './model/model.js'
import { limits, topics } from './model/business.js'
import { operationOf, toValue } from './operation.js'

export function catalogue(toolDraft, saved) {
  const extra = toolDraft && operationOf(toolDraft.form)
  const previous = saved?.extra || {}
  const custom = { ...previous }
  if (extra && !extra.error && !previous[extra.api]) custom[extra.api] = extra
  const apis = { ...k.apis },
    tasks = { ...k.tasks }
  for (const tool of Object.values(custom)) {
    apis[tool.api] = tool.operation
    for (const task of tool.tasks) tasks[task.id] = task
  }
  return { apis, tasks, extra: custom, tool: extra && !extra.error ? custom[extra.api] : null }
}
export function opening(id = 'draft', sample = false) {
  if (id !== 'draft') {
    const p = k.procs[id],
      { start, finish } = limits(p)
    const proc = structuredClone(p)
    proc.version++
    proc.startText = start
    proc.finishText = finish
    const active = subjectEvidence(p).filter((t) => t.status === 'reviewed')
    if (active.length) proc.scopes = active.map(({ id, role }) => ({ id, role }))
    for (const s of proc.stages)
      for (const job of s.jobs) {
        const place = k.history.published[id].local.get(job.id)
        job.criterion = place.criterion
        // Capture the source revision's roles before the author changes the
        // tool. A candidate still needs an explicit decision in this draft.
        job.roles = rolesAt(place).map(({ id, role, status }) => ({ id, role, status }))
      }
    return proc
  }
  const { name, category, system, object, startText, finishText, stage, scopes } = newRegistration()
  const stages = [
    {
      id: 'stage1',
      name: stage,
      jobs: [
        {
          id: 'job1',
          name: '가동 전 인계 확인',
          action: 'confirm',
          roles: [],
          description: '라인 인계서에서 인수 담당자와 미완료 항목을 확인합니다.',
          criterion: '미완료 항목별 처리 담당자와 예정일을 기록합니다.',
        },
      ],
    },
  ]
  if (sample)
    stages.push(
      {
        id: 'stage2',
        name: '설비 상태 점검',
        jobs: [
          {
            id: 'job2',
            name: '점검 설비 조회',
            action: 'read',
            roles: [{ ...scopes[0] }],
            api: 'equipment',
            inputs: { factoryId: { kind: 'context', value: 'FAB-01' } },
            deps: ['job1'],
            description: '가동 대상 설비와 모델을 확인합니다.',
            criterion: k.tasks.equipment.rule,
          },
          {
            id: 'job3',
            name: '가동 전 알람 확인',
            action: 'assess',
            roles: [{ ...scopes[1] }],
            api: 'alarm',
            inputs: {
              equipmentId: { kind: 'result', job: 'job2', key: 'equipmentId' },
              level: { kind: 'user', value: 'WARN' },
            },
            description: '대상 설비에서 조회 등급 이상의 알람을 확인합니다.',
            criterion: k.tasks.alarm.rule,
          },
        ],
      },
      {
        id: 'stage3',
        name: '가동 판단',
        jobs: [
          {
            id: 'job4',
            name: '가동 가능 여부 기록',
            action: 'record',
            roles: scopes,
            description: '인계서와 설비의 알람 기록을 대조합니다.',
            criterion: '가동 여부와 판단 이유를 기록하고 담당자에게 알립니다.',
            deps: ['job3'],
          },
        ],
      },
    )
  return {
    id: 'draft',
    version: 1,
    name,
    category,
    purposes: [category],
    ...(sample ? { scopes: structuredClone(scopes) } : {}),
    system,
    area: 'ems1',
    object,
    startText,
    finishText,
    stages,
  }
}
export const manual = (id) => ({ id, name: '새 작업', description: '', criterion: '', roles: [] })
// The position owns the author's instructions. Tool selection changes its
// binding only. A fresh placeholder may borrow examples to start the draft.
export function changeTask(job, task) {
  const { api, apiVersion, task: previous, taskVersion, inputs, ...position } = job
  if (!task) return position
  const sameOperation = api === task.api && (apiVersion == null || apiVersion === task.apiVersion)
  const placeholder = !api && job.name === manual(job.id).name && !job.description && !job.criterion
  return {
    ...position,
    name: placeholder || !job.name ? task.name : job.name,
    description: job.description || task.description || task.operation.description,
    criterion: job.criterion || task.rule,
    api: task.api,
    apiVersion: task.apiVersion,
    task: task.id,
    taskVersion: task.version,
    inputs:
      sameOperation && inputs
        ? inputs
        : Object.fromEntries(
            Object.entries(task.operation.inputs).map(([key, field]) => [
              key,
              { kind: 'user', value: field.example },
            ]),
          ),
  }
}

export function primaryPurpose(proc, category) {
  const purposes = new Set(proc.purposes || [proc.category])
  // Promoting an additional purpose keeps the previous one in the list.
  if (!purposes.has(category)) purposes.delete(proc.category)
  purposes.delete(category)
  return { category, purposes: [category, ...purposes] }
}

function validRoles(items = []) {
  const seen = new Set()
  for (const { id, role } of items) {
    if (!Object.hasOwn(topics, id) || !role?.trim()) return false
    const key = id + '/' + role.trim()
    if (seen.has(key)) return false
    seen.add(key)
  }
  return true
}
export function nextId(proc, prefix) {
  const ids = new Set(proc.stages.flatMap((s) => [s.id, ...s.jobs.map((j) => j.id)]))
  let i = 1
  while (ids.has(prefix + i)) i++
  return prefix + i
}
export const keyFor = (ref) => ref.job + '/' + ref.key
export function choices(apis, proc, job, input) {
  const choices = []
  for (const src of flatten(proc)) {
    if (src.id === job.id || !src.api) continue
    for (const [key, field] of Object.entries(apis[src.api].outputs)) {
      const ref = { kind: 'result', job: src.id, key, confirmed: true }
      const check = compatibility(src.api, key, job.api, input, apis)
      choices.push({
        id: keyFor(ref),
        ref,
        src,
        field,
        check,
        label: src.no + ' ' + src.name + ' · ' + field.name,
      })
    }
  }
  const priority = { verified: 0, review: 1, blocked: 2 }
  return choices.sort((l, r) => priority[l.check.status] - priority[r.check.status])
}
export function removeJob(proc, jid) {
  const stage = proc.stages.find((s) => s.jobs.some((j) => j.id === jid))
  if (!stage || flatten(proc).length === 1) throw Error('절차에 작업이 하나 이상 필요합니다.')
  const removeStage = stage.jobs.length === 1
  const jobs = flatten(proc)
  const next = jobs[jobs.findIndex((j) => j.id === jid) + 1] || jobs.at(-2)
  stage.jobs = stage.jobs.filter((j) => j.id !== jid)
  if (removeStage) proc.stages = proc.stages.filter((s) => s !== stage)
  for (const s of proc.stages) {
    for (const item of [s, ...s.jobs]) {
      if (item.deps) item.deps = item.deps.filter((id) => id !== jid && (!removeStage || id !== stage.id))
      for (const [key, ref] of Object.entries(item.inputs || {}))
        if (ref.job === jid) item.inputs[key] = { kind: 'result', job: '', key: '' }
    }
  }
  return next.id
}
export function validate(proc, resources) {
  const { apis, tasks, extra } = resources
  const result = { proc, apis, extra, issues: [], plan: null }
  const fault = (id, message) => result.issues.push({ id, message })
  if (!proc.name.trim() || !proc.startText.trim() || !proc.finishText.trim())
    fault('info', '절차 이름, 시작 조건과 완료 기준을 입력하세요.')
  if (AREAS[proc.area]?.system !== proc.system) fault('info', '시스템에 속한 업무 영역을 선택하세요.')
  const purposes = proc.purposes || [proc.category]
  if (
    !purposes.includes(proc.category) ||
    purposes.some((id) => !Object.hasOwn(categories, id)) ||
    new Set(purposes).size !== purposes.length
  )
    fault('info', '주 목적을 포함해 업무 목적을 겹치지 않게 선택하세요.')
  if (!validRoles(proc.scopes)) fault('info', '업무 대상의 역할을 겹치지 않게 작성하세요.')
  const all = flatten(proc)
  if (!all.length) fault('info', '업무에 작업을 추가하세요.')
  for (const s of proc.stages)
    if (!s.name.trim() || !s.jobs.length) fault(s.id, '단계 이름과 작업을 확인하세요.')
  for (const job of all) {
    if (!job.name.trim()) fault(job.id, job.no + ' 작업 이름을 입력하세요.')
    if (!job.criterion?.trim()) fault(job.id, job.no + ' 완료 기준을 작성하세요.')
    if (job.action && !Object.hasOwn(actionNames, job.action))
      fault(job.id, job.no + ' 작업 행위를 다시 선택하세요.')
    if (!validRoles(job.roles)) fault(job.id, job.no + ' 대상별 역할을 입력하고 중복을 확인하세요.')
    if (!job.api) continue
    const api = apis[job.api]
    if (!api) {
      fault(job.id, job.no + ' 도구를 다시 지정하세요.')
      continue
    }
    const values = {}
    for (const [input, field] of Object.entries(api.inputs)) {
      const ref = job.inputs?.[input]
      if (!ref) {
        fault(job.id, field.name + '의 출처를 선택하세요.')
        continue
      }
      if (ref.kind === 'result') {
        const from = all.find((j) => j.id === ref.job)
        const test = from?.api ? compatibility(from.api, ref.key, job.api, input, apis) : null
        if (!test || test.status === 'blocked')
          fault(job.id, job.no + ' ' + field.name + '의 연결을 수정하세요.')
        else if (
          test.status === 'review' &&
          ref.checked !== stamp([from.api, apis[from.api].version, ref.key, job.api, api.version, input])
        )
          fault(job.id, job.no + ' ' + field.name + '의 의미를 확인하세요.')
        values[input] = field.example
      } else values[input] = ref.value
    }
    for (const [key, item] of Object.entries(api.inputs)) {
      const { error } = toValue(item, values[key])
      if (error) fault(job.id, job.no + ' ' + error)
    }
  }
  if (result.issues.length) return result
  try {
    const plan = indexPlan(proc, apis, tasks, address)
    const pinned = [
      proc,
      plan.places.map((x) => (x.tid ? [tasks[x.tid].version, apis[x.job.api], x.criterion] : null)),
    ]
    result.plan = { ...plan, signature: stamp(pinned) }
  } catch (e) {
    fault(
      null,
      e.message.includes('순환')
        ? '선행 조건이 순환합니다. 입력 연결과 별도 선행을 확인하세요.'
        : '작업과 도구의 연결을 확인하세요.',
    )
  }
  return result
}
