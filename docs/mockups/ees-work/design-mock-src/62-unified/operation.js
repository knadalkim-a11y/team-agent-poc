import { knowledge as k } from './knowledge.js'
import { stamp } from './plans.js'
import { standardMeanings, technicalRule } from './semantics.js'

export const fieldTypes = { string: '문자', integer: '정수', number: '숫자' }
export const newField = () => ({ key: '', name: '', type: 'string', example: '', concept: '', unit: '' })
export function template() {
  return {
    apiName: '설비 온도 조회',
    service: '설비 관리',
    operation: 'temperatureReading',
    path: '/v1/equipment/temperature',
    description: '선택한 설비의 최근 온도를 조회합니다.',
    inputs: [
      {
        key: 'equipmentId',
        name: '설비 ID',
        type: 'string',
        example: 'EQP-1042',
        concept: 'equipment',
        unit: '',
      },
    ],
    outputs: [
      { key: 'temperature', name: '현재 온도', type: 'number', example: '24.6', concept: '', unit: '°C' },
    ],
    variant: false,
    taskName: '온도 허용 범위 확인',
    criterion: '허용 범위와 비교해 이탈 여부를 기록합니다.',
  }
}
const safe = (s) => /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/.test(s) && !Object.hasOwn(Object.prototype, s)
export function toValue(item, value) {
  const raw = String(value ?? '').trim()
  if (!raw) return { error: item.name + ' 값을 입력하세요.' }
  if (item.type === 'string') return { value: raw }
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw) || !Number.isFinite(Number(raw)))
    return { error: item.name + '에 숫자를 입력하세요.' }
  if (item.type === 'integer' && !Number.isSafeInteger(Number(raw)))
    return { error: item.name + '에 정수를 입력하세요.' }
  return { value: Number(raw) }
}
export function operationOf(form) {
  const identifier = form.operation.trim()
  const name = form.apiName.trim()
  const path = form.path.trim(),
    service = form.service.trim()
  const err = (error, page = 'basic') => ({ error, page })
  if (!name || !service) return err('API와 서비스 이름을 입력하세요.')
  if (!safe(identifier)) return err('식별자는 영문으로 시작하고 영문, 숫자와 밑줄만 사용하세요.')
  if (Object.hasOwn(k.tasks, identifier))
    return err('이미 등록한 식별자입니다. 기존 도구를 선택하거나 식별자를 변경하세요.')
  if (!/^\/[a-zA-Z0-9_/-]+$/.test(path) || path.includes('//'))
    return err('요청 경로는 /로 시작하는 상대 경로입니다.')
  if (Object.values(k.apis).some((x) => x.path === path && x.service === service))
    return err('같은 서비스에 이미 등록된 조회 경로입니다.')
  if (form.variant && (!form.taskName.trim() || !form.criterion.trim() || form.taskName.trim() === name))
    return err('별도 작업의 이름과 완료 기준을 구체적으로 작성하세요.')
  const api = 'draft_' + identifier + '_' + stamp(form)
  const operation = {
    service,
    name,
    identifier,
    path,
    method: 'GET',
    version: 1,
    inputs: {},
    outputs: {},
    description: form.description.trim() || name,
  }
  for (const [side, label] of [
    ['inputs', '입력'],
    ['outputs', '결과'],
  ]) {
    const fields = operation[side]
    if (side === 'outputs' && !form.outputs.length) return err('결과를 하나 이상 등록하세요.', side)
    for (const item of form[side]) {
      const key = item.key.trim()
      if (!safe(key) || !item.name.trim())
        return err(label + '의 표시명과 영문 필드명을 확인하세요.', side)
      if (fields[key]) return err(label + '에 같은 필드명을 두 번 사용할 수 없습니다.', side)
      if (
        item.concept &&
        (!standardMeanings.some((x) => x.id === item.concept) || item.type !== 'string')
      )
        return err('선택한 의미는 문자 필드에만 적용할 수 있습니다.', side)
      const { error, value } = toValue(item, item.example)
      if (error) return err(label + ' 예시 · ' + error, side)
      fields[key] = {
        name: item.name.trim(),
        example: value,
        type: item.type,
        unit: item.unit.trim() || undefined,
        concept: item.concept || undefined,
      }
    }
  }
  const basic = {
    api,
    id: api,
    name,
    operation,
    version: 1,
    apiVersion: 1,
    description: operation.description,
    uses: [],
    base: true,
    rule: technicalRule(api, operation),
  }
  const special = {
    ...basic,
    id: api + '_check',
    base: false,
    name: form.taskName.trim(),
    rule: form.criterion.trim(),
  }
  return {
    api,
    operation,
    task: form.variant ? special : basic,
    tasks: form.variant ? [basic, special] : [basic],
  }
}
