import { makePlant, AREAS } from './plant.js'
export { AREAS }
// All data is synthetic. Graph edges are derived from these definitions. Each
// input points to a job in the same revision, never to the nearest same-named API.
export const SYSTEMS = {
  EMS: {
    name: 'EMS',
    full: '설비 관리 시스템',
    description: '설비의 가동 상태와 알람, 점검 이력을 관리합니다.',
  },
  MES: { name: 'MES', full: '생산 관리 시스템', description: '공정 조건과 공정별 생산 실적을 관리합니다.' },
  FDC: {
    name: 'FDC',
    full: '이상 감지 시스템',
    description: '센서 신호를 분석해 설비 이상 징후를 확인합니다.',
  },
}
const api = (name, service, path, inputs, outputs, description) => ({
  name,
  service,
  path,
  inputs,
  outputs,
  description,
  version: 1,
  method: 'GET',
})
const field = (name, example, type = 'string') => ({ name, example, type })
export const APIS = {
  equipment: api(
    '설비 목록 조회',
    '설비 관리',
    '/v1/equipment',
    { factoryId: field('공장 ID', 'FAB-01') },
    { equipmentId: field('설비 ID', 'EQP-1042'), model: field('설비 모델', 'P-120') },
    '선택한 공장에 배정된 점검 대상 설비와 모델 정보를 조회합니다.',
  ),
  criteria: api(
    '점검 기준 조회',
    '설비 관리',
    '/v1/checks/criteria',
    { model: field('설비 모델', 'P-120') },
    { minLevel: field('최소 등급', 'WARN'), interval: field('점검 주기', '8h') },
    '설비 모델에 따라 확인할 알람의 최소 등급과 점검 주기를 가져옵니다.',
  ),
  state: api(
    '가동 상태 조회',
    '설비 관리',
    '/v1/equipment/state',
    { equipmentId: field('설비 ID', 'EQP-1042') },
    { state: field('가동 상태', 'RUN'), uptime: field('가동 시간', '12h') },
    '해당 설비의 최근 상태와 연속 가동 시간을 조회합니다.',
  ),
  alarm: api(
    '설비 알람 조회',
    '알람 관리',
    '/v1/alarms/active',
    { equipmentId: field('설비 ID', 'EQP-1042'), level: field('알람 등급', 'WARN') },
    { alarmId: field('알람 ID', 'AL-2048'), alarmCode: field('알람 코드', 'W204') },
    '선택한 설비에서 기준 등급 이상으로 발생한 알람을 조회합니다.',
  ),
  history: api(
    '알람 이력 조회',
    '알람 관리',
    '/v1/alarms/history',
    { alarmId: field('알람 ID', 'AL-2048') },
    { eventTime: field('발생 시각', '07:42'), count: field('발생 횟수', '3', 'integer') },
    '선택한 알람의 발생 시각과 최근 발생 횟수를 확인합니다.',
  ),
  guide: api(
    '조치 기준 조회',
    '알람 관리',
    '/v1/guides',
    { code: field('알람 코드', 'W204') },
    { guide: field('조치 방법', '온도 센서 점검'), group: field('담당 부서', '설비운영팀') },
    '알람 코드에 해당하는 표준 조치 방법과 담당 부서를 확인합니다.',
  ),
  pm: api(
    '보전 이력 조회',
    '보전 관리',
    '/v1/maintenance',
    { equipmentId: field('설비 ID', 'EQP-1042') },
    { lastDate: field('최근 점검일', '12월 8일'), order: field('보전 번호', 'PM-820') },
    '최근 정기 보전 일자와 관련 작업 번호를 확인합니다.',
  ),
  recipe: api(
    '공정 조건 조회',
    '공정 관리',
    '/v1/recipes',
    { equipmentId: field('설비 ID', 'EQP-1042') },
    { recipeId: field('공정 조건 ID', 'RCP-31'), process: field('공정명', '세정') },
    '대상 설비에 등록된 표준 공정 조건을 가져옵니다.',
  ),
  lot: api(
    '생산 실적 조회',
    '공정 관리',
    '/v1/lots',
    { recipeId: field('공정 조건 ID', 'RCP-31') },
    { lotId: field('LOT ID', 'LOT-024'), quantity: field('완료 수량', '62', 'integer') },
    '공정 조건별 투입 이력과 완료 수량을 조회합니다.',
  ),
  sensor: api(
    '센서 값 조회',
    '센서 모니터링',
    '/v1/sensors',
    { equipmentId: field('설비 ID', 'EQP-1042') },
    { sensorId: field('센서 ID', 'TH-007'), reading: field('측정 온도', '43.8', 'number') },
    '대상 설비의 센서 번호와 가장 최근 측정값을 확인합니다.',
  ),
  rule: api(
    '이상 기준 조회',
    '센서 모니터링',
    '/v1/sensors/rules',
    { sensorId: field('센서 ID', 'TH-007') },
    { threshold: field('관리 상한', '42', 'number'), minLevel: field('경보 등급', 'WARN') },
    '선택된 센서에 적용되는 관리 상한과 경보 기준을 조회합니다.',
  ),
  report: api(
    '검사 결과 조회',
    '품질 관리',
    '/v1/inspections',
    { lotId: field('LOT ID', 'LOT-024') },
    { yieldRate: field('양품률', '99.7', 'number'), defect: field('불량 유형', '치수') },
    '생산 LOT의 검사 결과와 대표 불량 유형을 확인합니다.',
  ),
}

const val = (value, kind = 'constant') => ({ kind, value })
export const ref = (job, key) => ({ kind: 'result', job, key })
const runFactory = val('FAB-01', 'context')
const eqId = val('EQP-1042', 'user')
const job = (id, name, api, inputs, description) => ({
  id,
  name,
  api,
  inputs,
  description: description || APIS[api].description,
})
const manual = (id, name, description, deps = []) => ({ id, name, description, deps })
const stage = (name, ...jobs) => ({ name, jobs })
const equipment = () =>
  job(
    'eq',
    '점검 설비 조회',
    'equipment',
    { factoryId: runFactory },
    '이번 교대조가 점검할 설비의 ID와 모델을 확인합니다.',
  )
const base = () => job('base', '점검 기준 조회', 'criteria', { model: ref('eq', 'model') })
/** @typedef {ReturnType<typeof val>|ReturnType<typeof ref>} InputSource */
/** @param {InputSource} [equipmentId] */
const state = (equipmentId = ref('eq', 'equipmentId')) =>
  job('run', '설비 상태 조회', 'state', { equipmentId })
/** @param {InputSource} [equipmentId] @param {InputSource} [level] */
const alarms = (equipmentId = eqId, level = val('WARN')) =>
  job(
    'alert',
    '발생 알람 조회',
    'alarm',
    { equipmentId, level },
    '점검 대상 설비에서 기준 등급 이상의 알람을 조회합니다.',
  )
const history = () => job('events', '알람 이력 조회', 'history', { alarmId: ref('alert', 'alarmId') })
const guide = () => job('action', '조치 기준 조회', 'guide', { code: ref('alert', 'alarmCode') })
const sensor = () => job('sensor', '센서 값 확인', 'sensor', { equipmentId: eqId })
const rule = () => job('limit', '이상 기준 확인', 'rule', { sensorId: ref('sensor', 'sensorId') })
const body = (name, system, version, description, entry, stages) => ({
  name,
  system,
  version,
  description,
  entry,
  stages,
})

const initial = {
  shift: body(
    '교대 전 설비 점검',
    'EMS',
    3,
    '교대 전 설비 상태와 알람을 확인하고 조치 내역을 인계합니다.',
    'alert',
    [
      stage(
        '점검 준비',
        manual(
          'prep',
          '교대 정보 확인',
          '교대 시간과 담당자를 확인하고 이전 근무자가 남긴 특이 사항을 검토합니다.',
        ),
        equipment(),
        base(),
      ),
      stage(
        '설비 상태 확인',
        state(),
        { ...alarms(ref('eq', 'equipmentId'), ref('base', 'minLevel')), deps: ['prep'] },
        history(),
      ),
      stage(
        '이상 조치',
        guide(),
        manual(
          'record',
          '조치 결과 기록',
          '발생 이력과 조치 기준을 대조한 뒤 담당 부서와 실제 조치 내용을 기록합니다.',
          ['events', 'action'],
        ),
      ),
      stage(
        '점검 결과 정리',
        manual('recheck', '미조치 항목 확인', '다음 교대에 전달할 미조치 항목과 담당 부서를 확인합니다.', [
          'record',
          'events',
          'action',
          'run',
        ]),
        manual('report', '점검 결과 작성', '주요 알람과 설비별 조치 내용을 정리합니다.', [
          'recheck',
          'record',
        ]),
      ),
      stage(
        '교대 인계',
        manual('share', '인계 사항 전달', '다음 교대 담당자에게 특이 사항과 미조치 항목을 전달합니다.', [
          'report',
        ]),
        manual('finish', '인계 완료 확인', '인수자의 확인 여부를 검토하고 점검을 마칩니다.', ['share']),
      ),
    ],
  ),
  incident: body(
    '이상 알람 대응',
    'EMS',
    5,
    '경보 등급의 알람을 확인하고 담당 부서에 조치를 요청합니다.',
    'alert',
    [
      stage('알람 접수', manual('receive', '이상 설비 확인', '보고된 설비 번호를 확인합니다.'), {
        ...alarms(eqId, val('CRIT')),
        name: '긴급 알람 확인',
        description: '담당자가 접수한 설비에서 긴급 등급 알람을 찾습니다.',
      }),
      stage(
        '이력 확인',
        history(),
        manual('review', '최근 이력 대조', '재발 여부와 대응 우선순위를 확인합니다.', [
          'receive',
          'events',
        ]),
      ),
      stage(
        '대응 기록',
        manual('reply', '대응 내용 기록', '처리 결과를 현장 담당자에게 공유합니다.', ['review']),
      ),
    ],
  ),
  regular: body(
    '설비 정기 점검',
    'EMS',
    2,
    '40개 호기의 보전 이력과 가동 조건을 점검합니다.',
    'eq',
    Array.from({ length: 40 }, (_, i) => {
      const num = String(i + 1).padStart(2, '0')
      return stage(
        num + '호기 정기 점검',
        ...(i === 0 ? [equipment()] : []),
        job('maint' + i, '보전 이력 확인', 'pm', {
          equipmentId: i === 0 ? ref('eq', 'equipmentId') : val('EQP-10' + num),
        }),
        manual(
          'check' + i,
          '점검 결과 확인',
          num + '호기 정기 보전 내역을 확인하고 다음 점검 일정을 기록합니다.',
          ['maint' + i],
        ),
      )
    }),
  ),
  transfer: body(
    '신규 공정 횡전개',
    'MES',
    4,
    '검증한 공정 조건과 대상 설비의 현재 상태를 비교합니다.',
    'recipe',
    [
      stage('대상 선정', equipment(), state()),
      stage(
        '공정 검토',
        job('recipe', '공정 조건 대조', 'recipe', { equipmentId: ref('eq', 'equipmentId') }),
        {
          ...alarms(ref('eq', 'equipmentId'), val('INFO')),
          name: '초기 알람 확인',
          description: '공정을 적용하기 전에 대상 설비의 모든 등급 알람을 확인합니다.',
        },
      ),
      stage('검토 완료', {
        ...manual(
          'record',
          '적용 조건 확인',
          '공정 조건과 알람을 함께 검토해 적용 가능 여부를 기록합니다.',
        ),
        deps: ['run', 'recipe', 'alert'],
      }),
    ],
  ),
  production: body(
    '일일 생산 마감',
    'MES',
    6,
    '가동 현황과 LOT별 생산 실적, 검사 결과를 취합합니다.',
    'lot',
    [
      stage(
        '생산 현황 확인',
        state(eqId),
        job('recipe', '공정 조건 확인', 'recipe', { equipmentId: eqId }),
      ),
      stage(
        '실적 대조',
        job('lot', 'LOT 실적 조회', 'lot', { recipeId: ref('recipe', 'recipeId') }),
        job('report', '검사 결과 대조', 'report', { lotId: ref('lot', 'lotId') }),
      ),
      stage(
        '마감',
        manual('check', '실적 확정', '생산 실적과 품질 지표를 대조하고 마감합니다.', [
          'run',
          'lot',
          'report',
        ]),
      ),
    ],
  ),
  anomaly: body(
    '센서 이상 감지',
    'FDC',
    2,
    '센서 측정값을 기준과 대조해 관련 설비의 경보를 확인합니다.',
    'alert',
    [
      stage('신호 확인', sensor(), rule()),
      stage(
        '경보 대조',
        {
          ...alarms(eqId, ref('limit', 'minLevel')),
          task: 'watchAlarm',
          name: '감시 코드 대조',
          description: '조회한 알람 코드가 센서 감시 목록에 포함되는지 대조해 기록합니다.',
        },
        {
          ...manual('match', '이상 여부 판정', '센서 측정값과 알람 내용을 검토합니다.'),
          deps: ['sensor', 'limit', 'alert'],
        },
      ),
    ],
  ),
  analysis: body(
    '설비 이상 분석',
    'FDC',
    7,
    '알람 이력과 센서 상태를 점검하고 후속 조치 기준을 확인합니다.',
    'events',
    [
      stage(
        '현상 파악',
        job('events', '알람 이력 조회', 'history', { alarmId: val('AL-2048', 'user') }),
        sensor(),
      ),
      stage('기준 비교', rule(), job('action', '조치 기준 확인', 'guide', { code: val('W204', 'user') })),
      stage(
        '결과 공유',
        manual('report', '분석 결과 작성', '원인과 후속 조치 내용을 요약합니다.', [
          'events',
          'limit',
          'action',
        ]),
      ),
    ],
  ),
  quality: body('품질 이상 검토', 'MES', 3, '공정별 검사 결과와 설비 점검 기준을 대조합니다.', 'report', [
    stage(
      '검사 대상 확인',
      job('lot', 'LOT 정보 조회', 'lot', { recipeId: val('RCP-31', 'user') }),
      job('report', '검사 결과 조회', 'report', { lotId: ref('lot', 'lotId') }),
    ),
    stage(
      '기준 검토',
      job('base', '점검 기준 확인', 'criteria', { model: val('P-120', 'user') }),
      job('action', '조치 기준 확인', 'guide', { code: val('W204', 'user') }),
    ),
    stage(
      '결과 등록',
      manual('share', '조치 방향 확인', '검토 결과를 품질 담당자와 공유합니다.', [
        'report',
        'base',
        'action',
      ]),
    ),
  ]),
}
export const PROCEDURES = Object.fromEntries(
  Object.entries(initial).map(([id, p]) => [
    id,
    { id, ...p, stages: p.stages.map((s, n) => ({ ...s, id: 's' + n })) },
  ]),
)
export const ALL_PROCEDURES = makePlant(PROCEDURES, APIS)
for (const id in PROCEDURES) PROCEDURES[id] = ALL_PROCEDURES[id]
export const kinds = { proc: '업무 절차', api: 'API', field: '결과 필드', system: '시스템' }
export const bindings = {
  result: '작업 결과',
  context: '실행 위치',
  constant: '고정값',
  user: '담당자 입력',
}
export const two = (n) => String(n).padStart(2, '0')
export const flatten = (p) =>
  p.stages.flatMap((s, i) =>
    s.jobs.map((j, k) => ({
      ...j,
      no: i + 1 + '.' + (k + 1),
      stage: s.id,
      stageNo: i + 1,
      stageName: s.name,
      procedure: p.id,
    })),
  )
export const apiOf = (j) => APIS[j.api]
export const nextUses = (jobs, j, key) =>
  jobs.flatMap((to) =>
    Object.entries(to.inputs || {})
      .filter(([, v]) => v.kind === 'result' && v.job === j.id && (!key || key === v.key))
      .map(([input, v]) => ({ input, to, key: v.key, from: j })),
  )
export function source(jobs, j, key) {
  const ref = j.inputs[key]
  if (ref.kind !== 'result') return { ref, value: ref.value }
  const origin = jobs.find((o) => o.id === ref.job)
  const output = apiOf(origin).outputs[ref.key]
  return { ref, value: output.example, origin, output }
}
export function versionName(p) {
  return 'v' + p.version
}
export function collect(procs) {
  const nodes = [],
    edges = [],
    table = {},
    index = {}
  const node = (id, kind, name, details) => {
    const n = { id, kind, name, ...details }
    index[id] = n
    nodes.push(n)
    return n
  }
  function link(s, t, kind, details = {}) {
    let e = { source: s, target: t, kind, id: s + '~' + t, ...details }
    edges.push(e)
    return e
  }
  for (const [id, s] of Object.entries(SYSTEMS)) node(id, 'system', s.name, { ...s })
  for (const [id, p] of Object.entries(procs)) {
    const jobs = flatten(p)
    table[id] = jobs
    node(id, 'proc', p.name, { ...p, jobs })
    link(id, p.system, 'system')
    for (const apiId of new Set(jobs.map((j) => j.api).filter(Boolean))) {
      const use = jobs.filter((j) => j.api === apiId)
      link(id, apiId, 'api', { jobs: use })
    }
  }
  for (const [id, a] of Object.entries(APIS)) {
    const uses = edges.filter((e) => e.target === id)
    if (!uses.length) continue
    node(id, 'api', a.name, { ...a, uses })
    for (const [key, f] of Object.entries(a.outputs)) {
      const connections = uses.flatMap((e) => e.jobs.flatMap((j) => nextUses(table[e.source], j, key)))
      if (!connections.length) continue
      const fieldId = id + '.' + key
      node(fieldId, 'field', f.name, { ...f, key, api: id, connections })
      link(id, fieldId, 'field', { connections })
    }
  }
  const neighbors = Object.fromEntries(nodes.map((n) => [n.id, []]))
  for (const e of edges) {
    neighbors[e.source].push(index[e.target])
    neighbors[e.target].push(index[e.source])
  }
  return { nodes, index, edges, table, neighbors }
}
export function pathBetween(from, to, graph) {
  if (!graph.index[from] || !graph.index[to]) return []
  const queue = [[from]],
    seen = new Set([from])
  for (const path of queue) {
    const id = path[path.length - 1]
    if (id === to) return path
    for (const neighbor of graph.neighbors[id]) {
      if (seen.has(neighbor.id)) continue
      seen.add(neighbor.id)
      queue.push([...path, neighbor.id])
    }
  }
  return []
}
export const edgeBetween = (graph, a, b) =>
  graph.edges.find((e) => (e.source === a && e.target === b) || (e.target === a && e.source === b))
export const relation = (e) => ({ api: '사용', system: '소속', field: '출력', binding: '입력' })[e.kind]

// A binding is evidence for an input of a specific later job. Display these
// only for the selected field. Never use them as undirected path shortcuts.
export function boundEdges(graph, field, system = 'all') {
  if (graph.index[field]?.kind !== 'field') return []
  const byApi = new Map()
  for (const row of graph.index[field].connections) {
    if (system !== 'all' && graph.index[row.from.procedure].system !== system) continue
    const api = row.to.api
    if (!byApi.has(api))
      byApi.set(api, {
        source: field,
        target: api,
        kind: 'binding',
        id: field + '~' + api,
        connections: [],
      })
    byApi.get(api).connections.push(row)
  }
  return [...byApi.values()]
}
