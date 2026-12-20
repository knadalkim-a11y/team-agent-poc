// Only this file knows the example business domains. All registrations use the same schema and evaluator.
import { uid, analyse, schemaFor, sampleText, emptyApi, newParam, localDate } from './schema.mjs'
import { ref, createJob, rule, metric, wire } from './engine.mjs'
export const cases = {
  jig: {
    system: 'EMS',
    title: '검사 지그 예방 점검',
    description: '사용 횟수가 많은 지그를 선별하고 최근 보전 이력을 확인합니다.',
    hint: '목록 조회 · 건별 반복',
    first: 'jigs',
  },
  alarm: {
    system: 'EMS',
    title: '설비 알람 장애 대응',
    description: '설비별 알람을 펼치고 등급이 높은 알람의 대응 방법을 확인합니다.',
    hint: '중첩 목록 · 입력 2개',
    first: 'alarms',
  },
  lot: {
    system: 'APC',
    title: 'LOT별 공정 조건 검증',
    description: '측정값과 공정 허용 범위를 비교하고 이탈한 LOT의 조치 대상을 확인합니다.',
    hint: '열 간 비교 · 일괄 전달',
    first: 'lots',
  },
}
const data = [
  ['1공장', 'A', '01', '101', 620, 0, [7, 38, 140]],
  ['1공장', 'A', '01', '102', 340, 0, [42, 91]],
  ['1공장', 'A', '02', '201', 810, 1, [3, 25, 56, 107]],
  ['1공장', 'A', '03', '301', 550, 0, [75]],
  ['1공장', 'B', '04', '401', 230, 0, [18, 54, 94]],
  ['1공장', 'B', '04', '402', 990, 1, [8, 55]],
  ['1공장', 'B', '04', '403', 750, 0, [14, 22, 86]],
  ['1공장', 'B', '05', '501', 460, 0, [102]],
  ['1공장', 'C', '06', '601', 120, 0, [63]],
  ['1공장', 'C', '07', '701', 500, 0, []],
  ['1공장', 'C', '07', '702', 380, 1, [6, 33, 96]],
  ['1공장', 'C', '08', '801', 90, 2, [35]],
  ['2공장', 'D', '11', '1101', 580, 1, [6, 24, 58]],
  ['2공장', 'D', '11', '1102', 240, 0, [5, 44, 95]],
  ['2공장', 'D', '12', '1201', 710, 0, [60]],
  ['2공장', 'E', '13', '1301', 360, 1, [13, 48]],
  ['2공장', 'E', '13', '1302', 620, 0, [9, 26, 95]],
  ['2공장', 'E', '14', '1401', 840, 2, [89, 130]],
]
const jigs = data.map(([plant, line, eq, jig, usage, state]) => ({
  jigId: 'JIG-' + jig,
  eqId: 'EQ-' + eq,
  usage,
  state: ['정상', '점검 필요', '사용 중지'][state],
  plant,
  line: line + '라인',
}))
const events = data.flatMap((row, i) =>
  row[6].map((days, j) => ({
    jigId: jigs[i].jigId,
    worked: new Date(Date.parse(localDate) - 86400000 * days).toISOString().slice(0, 10),
    task: ['정기 점검', '부품 교체', '세척', '정밀 교정'][(i + j) % 4],
    owner: ['이하준', '김민지', '박서현', '오지훈'][(i * 3 + j) % 4],
  })),
)
const equipment = [
  [
    'EQ-01',
    'A',
    [
      ['A01', 3, '접점 이상'],
      ['A12', 1, '예열 지연'],
    ],
  ],
  [
    'EQ-02',
    'A',
    [
      ['A01', 4, '접점 이상'],
      ['B02', 2, '압력 편차'],
    ],
  ],
  [
    'EQ-03',
    'B',
    [
      ['C21', 1, '센서 교정 예정'],
      ['B02', 3, '압력 편차'],
    ],
  ],
  [
    'EQ-04',
    'B',
    [
      ['A12', 2, '예열 지연'],
      ['C30', 4, '정렬 불량'],
    ],
  ],
  ['EQ-05', 'C', []],
].map(([eqId, line, alarms]) => ({
  eqId,
  line: line + '라인',
  alarms: alarms.map(([code, level, message], k) => ({
    code,
    level,
    message,
    eventId: 'AL-' + eqId.slice(-2) + '-' + String(k + 1).padStart(2, '0'),
  })),
}))
const guides = equipment.flatMap((e, i) =>
  e.alarms.map((a, k) => ({
    eqId: e.eqId,
    code: a.code,
    action: [
      '접점 마모 점검',
      '예열 설정 확인',
      '배선·커넥터 확인',
      '설정 압력 대조',
      '센서 교정 요청',
      '압력계 교차 확인',
      '예열 시간 점검',
      '가이드 위치 확인',
    ][i * 2 + k],
    team: ['설비 1조', '보전 2조', '설비 3조', '보전 1조'][i],
    minutes: [18, 10, 25, 30, 12, 40, 15, 50][i * 2 + k],
  })),
)
const lots = [
  ['01', 203, 200, 210, true],
  ['01', 213, 200, 210, true],
  ['02', 196, 198, 208, true],
  ['03', 225, 210, 220, false],
  ['03', 215, 210, 220, true],
  ['03', 217, 210, 220, true],
  ['01', 200, 200, 210, true],
  ['02', 208, 198, 208, false],
  ['02', 209, 198, 208, true],
].map(([recipe, temp, min, max, active], i) => ({
  lotId: 'LOT-' + (101 + i),
  recipe: 'R-' + recipe,
  temp,
  limits: { min, max },
  active,
}))
const reviews = lots.map((l) => ({
  lotId: l.lotId,
  recipe: l.recipe,
  step: l.active ? '재측정 요청' : '검토 대기',
  margin: Math.max(0, l.temp - l.limits.max, l.limits.min - l.temp),
  group: l.recipe === 'R-01' ? '공정 1조' : '공정 2조',
}))
const labels = {
  eventId: '발생 번호',
  jigId: '지그 ID',
  eqId: '설비 ID',
  usage: '사용 횟수',
  state: '지그 상태',
  plant: '공장',
  line: '라인',
  worked: '보전일',
  task: '작업 유형',
  owner: '담당자',
  code: '알람 코드',
  level: '알람 등급',
  message: '알람 내용',
  action: '권장 조치',
  team: '담당 조직',
  minutes: '예상 시간(분)',
  lotId: 'LOT ID',
  recipe: '레시피',
  temp: '측정 온도',
  min: '허용 하한',
  max: '허용 상한',
  active: '가동 중',
  step: '후속 조치',
  margin: '이탈 폭',
  group: '검토 조직',
  available: '가동 가능',
  temperature: '온도',
  status: '시스템 상태',
}
function api(system, id, name, path, payload, grain, purpose, config = [], method = 'GET') {
  const fields = schemaFor(analyse(payload), grain).map((f) => ({
    ...f,
    label: labels[f.label] || f.label,
  }))
  const inputs = config.map(
    ([
      key,
      match,
      label,
      type = 'string',
      required = false,
      where = 'query',
      value = '',
      compare = 'eq',
    ]) => newParam(key, type, { id: id + '-' + key, match, label, required, where, value, compare }),
  )
  return {
    ...emptyApi(system),
    id,
    name,
    path,
    sample: sampleText(payload),
    grain,
    purpose,
    fields,
    inputs,
    method,
  }
}
const jigInputs = [
  ['plant', 'data[].plant', '공장', 'string', false, 'query', '1공장'],
  ['line', 'data[].line', '라인'],
  ['eqId', 'data[].eqId', '설비 ID'],
]
const historyFilters = [
  ['days', 'items[].worked', '최근 일수', 'number', false, 'query', '90', 'recent'],
  ['task', 'items[].task', '작업 유형'],
]
export function starterApis() {
  return [
    api(
      'EMS',
      'jigs',
      '검사 지그 목록 조회',
      '/ems/jigs',
      { data: jigs },
      'data[]',
      '공장과 라인별로 지그의 사용 횟수와 상태를 조회합니다.',
      jigInputs,
    ),
    api(
      'EMS',
      'history',
      '지그 보전 이력 조회',
      '/ems/jigs/{jigId}/maintenance',
      { items: events },
      'items[]',
      '지그 하나의 기간별 보전 이력을 조회합니다.',
      [['jigId', 'items[].jigId', '지그 ID', 'string', true, 'path'], ...historyFilters],
    ),
    api(
      'EMS',
      'jig-batch',
      '지그 보전 이력 일괄 조회',
      '/ems/jigs/maintenance/search',
      { items: events },
      'items[]',
      '지그 목록을 한 번에 전달해 이력을 조회합니다.',
      [['jigIds', 'items[].jigId', '지그 ID', 'array', true, 'body'], ...historyFilters],
      'POST',
    ),
    api(
      'EMS',
      'alarms',
      '설비 알람 조회',
      '/ems/equipment/alarms',
      { result: { equipment } },
      'result.equipment[].alarms[]',
      '각 설비의 알람을 펼쳐 설비 ID와 함께 조회합니다.',
      [['line', 'result.equipment[].line', '라인']],
    ),
    api(
      'EMS',
      'guide',
      '설비별 알람 조치 조회',
      '/ems/equipment/{eqId}/alarms/{code}',
      { data: guides },
      'data[]',
      '설비와 알람 코드가 모두 일치하는 조치 지침을 확인합니다.',
      [
        ['eqId', 'data[].eqId', '설비 ID', 'string', true, 'path'],
        ['code', 'data[].code', '알람 코드', 'string', true, 'path'],
      ],
    ),
    api(
      'EMS',
      'status',
      '시스템 상태 조회',
      '/ems/status',
      { status: 'RUNNING', temperature: 36.5, available: true },
      '$',
      '단일 객체에서 가동 상태를 확인합니다.',
    ),
    api(
      'APC',
      'lots',
      'LOT 공정 조건 조회',
      '/apc/production/lots',
      { data: { lots } },
      'data.lots[]',
      'LOT별 측정값과 레시피 기준 온도를 조회합니다.',
      [['recipe', 'data.lots[].recipe', '레시피']],
    ),
    api(
      'APC',
      'review',
      'LOT 검토 대상 일괄 조회',
      '/apc/lot/review',
      { data: reviews },
      'data[]',
      '여러 LOT의 조건 이탈 폭과 검토 조직을 한 번에 조회합니다.',
      [['lotIds', 'data[].lotId', 'LOT ID', 'array', true, 'body']],
      'POST',
    ),
    api(
      'APC',
      'review-one',
      'LOT 검토 대상 조회',
      '/apc/lot/{lotId}/review',
      { data: reviews },
      'data[]',
      'LOT별 상세 검토 내용을 확인합니다.',
      [['lotId', 'data[].lotId', 'LOT ID', 'string', true, 'path']],
    ),
  ]
}
export const latest = (arr) => arr.filter((a) => !arr.some((b) => a.id === b.id && a.version < b.version))
export function sampleDoc(which = 'jig', catalog = starterApis()) {
  const c = cases[which]
  const selected = (id) => catalog.find((a) => a.id === id && a.version === 1)
  const a = selected(c.first),
    b = selected({ jig: 'history', alarm: 'guide', lot: 'review' }[which])
  const q = { ...createJob('api', '', a.name), api: ref(a), args: wire(a) }
  const f = createJob(
    'filter',
    q.id,
    { jig: '점검 대상 선별', alarm: '긴급 알람 선별', lot: '허용 범위 이탈 선별' }[which],
  )
  const by = (k) => a.fields.find((x) => x.key.endsWith('.' + k))
  if (which === 'jig') f.rules = [rule(by('usage'), '500')]
  if (which === 'alarm') f.rules = [rule(by('level'), '3')]
  if (which === 'lot') {
    f.match = 'any'
    f.rules = [
      { ...rule(by('temp'), '', 'lt'), other: by('min').key },
      { ...rule(by('temp'), '', 'gt'), other: by('max').key },
    ]
  }
  const mode = which === 'lot' ? 'batch' : 'each'
  const r = {
    ...createJob(
      'api',
      f.id,
      { jig: '지그별 보전 이력 조회', alarm: '알람별 조치 방법 조회', lot: '이탈 LOT 일괄 조회' }[which],
    ),
    mode,
    api: ref(b),
    args: wire(b, { fields: a.fields }, mode),
  }
  const s = createJob(
    'summary',
    r.id,
    { jig: '보전 이력 취합', alarm: '조치 대상 취합', lot: '레시피별 검증 결과 취합' }[which],
  )
  if (which === 'jig') {
    s.group = 'run'
    s.columns = ['data[].jigId', 'data[].eqId', 'data[].usage', 'data[].state']
    s.metrics = [metric('count', '', '이력 수'), metric('max', 'items[].worked', '최근 보전일')]
  } else if (which === 'alarm') {
    s.group = 'rows'
    s.columns = [
      'data[].eqId',
      'data[].code',
      'in:result.equipment[].alarms[].level',
      'data[].action',
      'data[].team',
      'data[].minutes',
    ]
  } else {
    s.group = 'group'
    s.by = 'data[].recipe'
    s.metrics = [
      metric('count', '', '이탈 LOT 수'),
      metric('max', 'data[].margin', '최대 이탈 폭'),
      metric('avg', 'data[].margin', '평균 이탈 폭'),
    ]
  }
  const stage = (name, ...jobs) => ({ id: uid(), name, jobs })
  const last =
    which === 'alarm'
      ? [
          {
            ...createJob('manual', '', '조치 지침 확인'),
            instructions: '설비 ID와 알람 코드를 확인하고 대응 담당자에게 조치 지침을 전달합니다.',
            criteria: '담당자와 조치 내용을 확인했습니다.',
            gate: s.id,
          },
        ]
      : []
  return {
    id: uid(),
    system: c.system,
    example: which,
    name: c.title,
    category: which === 'alarm' ? '장애대응' : '운영',
    desc: c.description,
    stages: [
      stage({ jig: '점검 대상 확인', alarm: '장애 현황 확인', lot: '공정 조건 확인' }[which], q, f),
      stage({ jig: '보전 이력 확인', alarm: '대응 지침 조회', lot: '검토 대상 조회' }[which], r),
      stage({ jig: '결과 정리', alarm: '조치 검토', lot: '결과 분석' }[which], s, ...last),
    ],
  }
}
export const sampleJson = {
  items: [
    { id: 'P-101', area: 'A', value: 42, active: true },
    { id: 'P-102', area: 'A', value: 78, active: false },
    { id: 'P-103', area: 'B', value: 91, active: true },
  ],
}
export const openApi = {
  openapi: '3.0.3',
  paths: {
    '/example/measurements': {
      get: {
        summary: '측정 결과 조회',
        parameters: [{ in: 'query', name: 'area', schema: { type: 'string' } }],
        responses: { 200: { content: { 'application/json': { example: sampleJson } } } },
      },
    },
  },
}

// Alternative shapes for a new registration. These are samples, never network endpoints.
export const apiStarters = [
  {
    title: '단일 값',
    name: '대기 작업 수 조회',
    path: '/example/queue/count',
    data: 27,
    labels: { '응답 값': '대기 건수' },
  },
  {
    title: '중첩 목록',
    name: '창고별 센서 조회',
    path: '/example/warehouses/sensors',
    data: {
      warehouses: [
        {
          zone: 'A구역',
          sensors: [
            { sensorId: 'S-01', temp: 43 },
            { sensorId: 'S-02', temp: 60 },
          ],
        },
        {
          zone: 'B구역',
          sensors: [
            { sensorId: 'S-03', temp: 75 },
            { sensorId: 'S-04', temp: 50 },
          ],
        },
      ],
    },
    labels: { zone: '창고 구역', sensorId: '센서 ID', temp: '온도' },
  },
  {
    title: 'OpenAPI',
    name: '측정 결과 조회',
    path: '/example/measurements',
    data: openApi,
    labels: { id: '항목 ID', area: '구역', value: '측정값', active: '가동 중' },
  },
]
