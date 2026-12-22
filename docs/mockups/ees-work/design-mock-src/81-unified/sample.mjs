// This fixture exists only in the offline design and its browser parity test.
const service_id = 'ems'
function operation(id, name, field, label, outputs) {
  const fields = outputs.map(([path, label, value]) => ({ path, label, type: typeof value }))
  const example = Object.fromEntries(outputs.map(([k, , v]) => [k, v]))
  return {
    id,
    name,
    version: 1,
    method: 'GET',
    url: '/' + id,
    service_id,
    service: 'EMS',
    purpose: name,
    example,
    fields,
    inputs: [{ name: field, label, type: 'string', in: 'query', required: true }],
    can_use: true,
    state: 'active',
  }
}
export const catalog = {
  services: [{ id: service_id, name: 'EMS' }],
  apis: [
    operation('state', '설비 상태 조회', 'eqId', '설비 ID', [
      ['state', '가동 상태', '이상'],
      ['vibration', '진동값', 18],
      ['eqId', '설비 ID', 'EQ-0007'],
    ]),
    operation('alarm', '알람 이력 조회', 'eqId', '설비 ID', [
      ['code', '알람 코드', 'E104'],
      ['level', '심각도', '경고'],
      ['count', '발생 횟수', 2],
    ]),
    operation('guide', '조치 방법 조회', 'code', '알람 코드', [
      ['step', '조치 방법', '센서 연결 확인'],
      ['team', '담당 부서', '설비 보전'],
    ]),
    operation('responsible', '설비 담당자 조회', 'eqId', '설비 ID', [
      ['contact', '담당자', '김보전'],
      ['unit', '담당 구역', '1라인'],
    ]),
  ],
}
export function sample(input = 'alert') {
  const nodes = {}
  function node(id, type, name, parent, more = {}) {
    nodes[id] = { id, type, name, parent, children: [], deps: [], ...more }
    if (parent) nodes[parent].children.push(id)
    return nodes[id]
  }
  const stage = (id, title) => node(id, 't', title, 'root')
  const job = (id, title, parent, changes = {}) =>
    node(id, 'j', title, parent, {
      mode: 'human',
      result_block: 'human_confirm',
      human_confirmation: true,
      ...changes,
    })
  const name = input === 'many' ? '라인별 설비 인수 점검' : '설비 이상 점검'
  node('root', 'p', name, null)
  if (input === 'many') {
    for (let i = 1; i <= 32; i++) {
      stage('s' + i, i + '구역 인수 점검')
      job('j' + i, i + '구역 설비 정보 확인', 's' + i)
      job('k' + i, i + '구역 점검 결과 기록', 's' + i)
    }
  } else {
    const use = (op, input) => ({
      id: op.id,
      operation_id: op.id,
      version: 1,
      inputs: { [op.inputs[0].name]: input },
      outputs: op.fields.map((f) => f.path),
    })
    const from = (job_id, connection_id, field) => ({
      result: { job_id, connection_id, field, mode: 'one' },
    })
    const [state, alarm, guide] = catalog.apis
    stage('initial', '가동 상태 확인')
    job('lookup', '설비 상태 조회', 'initial', {
      mode: 'tool',
      human_confirmation: false,
      instructions: '설비의 가동 상태와 진동값을 확인합니다.',
      inputs: [{ id: 'eq', label: '설비 ID', type: 'text', required: true }],
      api_connections: [use(state, { input: 'eq' })],
      route: {
        mode: 'branch',
        connection_id: 'state',
        rules: [{ field: 'state', op: 'eq', value: '이상', match: 'any', to: 'collect' }],
        otherwise: 'normal',
        empty: 'review',
        fail: 'review',
      },
    })
    stage('response', '상태별 대응')
    job('collect', '알람 원인과 조치 방법 조회', 'response', {
      instructions: '발생한 알람 코드로 표준 조치 방법을 찾습니다.',
      mode: 'tool',
      human_confirmation: false,
      deps: ['lookup'],
      connection_deps: ['lookup'],
      api_connections: [
        use(alarm, from('lookup', 'state', 'eqId')),
        use(guide, from('collect', 'alarm', 'code')),
      ],
      route: { mode: 'next', connection_id: 'guide', next: 'record', empty: '', fail: '' },
    })
    job('normal', '정상 가동 확인', 'response', {
      instructions: '설비가 정상 상태인지 확인합니다.',
      route: { mode: 'next', next: 'record' },
    })
    job('review', '현장 담당자 확인', 'response', {
      instructions: '설비 상태를 직접 확인합니다.',
      route: { mode: 'next', next: 'record' },
    })
    stage('finish', '점검 마감')
    job('record', '점검 결과 기록', 'finish', {
      instructions: '점검 결과와 후속 조치 내용을 남기세요.',
      confirmation_note_required: true,
    })
  }
  return {
    name,
    nodes,
    system_id: 'EMS',
    category: 'incident',
    execution_scope: 'system',
    job_order: 'sequential',
  }
}
