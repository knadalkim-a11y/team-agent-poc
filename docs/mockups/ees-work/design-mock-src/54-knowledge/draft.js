// Registration works on its own one-procedure preview. It never mutates the published index.
import { knowledge, buildKnowledge, materialize } from './knowledge.js'
export const newRegistration = () => ({
  name: '신규 라인 가동 준비',
  category: 'setup',
  system: 'EMS',
  object: 'machine',
  stage: '가동 조건 확인',
  task: 'alarm',
  label: '가동 전 알람 확인',
  inputs: {},
  apiName: '설비 온도 조회',
  operation: 'temperatureReading',
  path: '/v1/equipment/temperature',
  service: '설비 관리',
  input: 'equipmentId',
  output: 'temperature',
  variant: false,
  taskName: '온도 허용 범위 확인',
  criterion: '온도를 허용 범위와 비교해 이탈 여부를 기록합니다.',
})
const safeKey = (s) => /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(s) && !Object.hasOwn(Object.prototype, s)
function newOperation(form) {
  const id = form.operation.trim(),
    input = form.input.trim(),
    output = form.output.trim()
  const path = form.path.trim()
  if (!form.apiName.trim() || !form.service.trim()) return { error: 'API 이름과 서비스 이름을 입력하세요.' }
  if (!safeKey(id) || !safeKey(input) || !safeKey(output))
    return { error: '식별자와 필드 이름은 영문으로 시작하며 영문, 숫자, 밑줄을 사용할 수 있습니다.' }
  if (Object.hasOwn(knowledge.tasks, id))
    return { error: '이 식별자는 이미 등록했습니다. 새 식별자를 쓰거나 기존 작업을 선택하세요.' }
  if (!/^\/[a-zA-Z0-9_/-]+$/.test(path) || path.includes('//'))
    return { error: '경로는 /로 시작하는 상대 경로를 입력하세요.' }
  if (
    form.variant &&
    (!form.criterion.trim() || !form.taskName.trim() || form.apiName.trim() === form.taskName.trim())
  )
    return { error: '별도 작업 이름과 고유한 완료 기준을 입력하세요.' }
  return {
    id,
    operation: {
      path,
      version: 1,
      method: 'GET',
      name: form.apiName.trim(),
      service: form.service.trim(),
      description: '새 API 예시입니다.',
      inputs: { [input]: { name: input, type: 'string', example: 'EQP-1042' } },
      outputs: { [output]: { name: output, type: 'string', example: '24' } },
    },
  }
}
export function registrationPreview(form, fromTool, includeProc) {
  const oldTask = knowledge.tasks[form.task]
  const created = fromTool ? newOperation(form) : null
  if (created?.error) return created
  const api = created?.id || oldTask.api,
    operation = created?.operation || oldTask.operation
  const special = fromTool ? form.variant : !oldTask.base
  const task = special ? (fromTool ? api + '_check' : oldTask.id) : api
  const exceptions = special
    ? {
        [task]: {
          api,
          apiVersion: operation.version,
          version: 1,
          name: fromTool ? form.taskName.trim() : oldTask.name,
          rule: fromTool ? form.criterion.trim() : oldTask.rule,
          description: fromTool ? operation.description : oldTask.description,
        },
      }
    : {}
  if (includeProc && !(form.name.trim() && form.stage.trim() && form.label.trim()))
    return { error: '절차 이름, 단계 이름과 배치할 작업 이름을 입력하세요.' }
  const inputs = Object.fromEntries(
    Object.entries(operation.inputs).map(([key, port]) => [
      key,
      { kind: form.inputs[key]?.kind || 'user', value: form.inputs[key]?.value ?? port.example },
    ]),
  )
  if (includeProc && Object.values(inputs).some((x) => !String(x.value).trim()))
    return { error: '각 입력의 예시 값을 입력하세요.' }
  const job = {
    id: 'first',
    name: form.label.trim(),
    task,
    taskVersion: 1,
    api,
    apiVersion: operation.version,
    inputs,
  }
  const proc = {
    id: 'preview',
    version: 1,
    name: form.name.trim(),
    category: form.category,
    object: form.object,
    system: form.system,
    stages: [{ id: 's0', name: form.stage.trim(), jobs: [job] }],
  }
  const index = buildKnowledge(includeProc ? { preview: proc } : {}, { [api]: operation }, exceptions)
  const graph = materialize(index, null)
  return {
    graph,
    api,
    operation,
    task: index.tasks[task],
    tasks: index.byApi[api],
    job,
    proc,
    previous: fromTool ? 0 : oldTask.uses.length,
    existing: fromTool ? 0 : oldTask.pids.length,
  }
}
