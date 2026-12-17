import { assignJobSemantics, describeJig, jigs } from '../domain63.js'
// Deterministic fixtures. No records, operation identifiers or timestamps are
// loaded from the live service. Each area owns its tools and twenty procedures.
const catalog = [
  ['EMS', '일상 점검', '진공 펌프|검사 지그|냉각 장치|조립 지그|압력계', 'shift'],
  ['EMS', '알람 대응', '온도 경보|압력 경보|유량 경보|누수 경보|과전류 경보', 'incident'],
  ['EMS', '예방 보전', '컨베이어|필터|모터|이송 로봇|전원 장치', 'regular'],
  ['EMS', '설비 교체', '구동 축|모듈|실린더|압축기|베어링'],
  ['EMS', '에너지 관리', '전력 부하|압축 공기|냉각수|가스 공급|순수 공급'],
  ['MES', '공정 관리', '세정 조건|식각 조건|노광 조건|증착 조건|열처리 조건', 'transfer'],
  ['MES', '생산 실적', '라인 실적|교대 실적|공정 실적|재공 수량|완료 수량', 'production'],
  ['MES', '품질 관리', '외관 검사|두께 검사|치수 검사|불량 이력|수율 검사', 'quality'],
  ['MES', '자재 관리', '원자재|포장 자재|반제품|부자재|소모품'],
  ['MES', '작업 지시', '긴급 오더|배치 순서|설비 배정|작업 계획|출하 계획'],
  ['FDC', '신호 감시', '온도 신호|진동 신호|압력 신호|습도 신호|전류 신호', 'anomaly'],
  ['FDC', '이상 분석', '진동 편차|온도 편차|시간 편차|전압 편차|농도 편차', 'analysis'],
  ['FDC', '센서 교정', '열전대|가스 센서|광학 센서|변위 센서|진동 센서'],
  ['FDC', '통계 관리', '공정 능력|관리 한계|산포 지수|추세 지표|표본 기준'],
  ['FDC', '데이터 수집', '장비 로그|수집 주기|태그 목록|수집 채널|이벤트 이력'],
]
export const AREAS = Object.fromEntries(
  catalog.map(([system, name, subjects, core], i) => {
    const id = system.toLowerCase() + String((i % 5) + 1)
    return [id, { id, kind: 'area', name, system, subjects: subjects.split('|'), core }]
  }),
)
// Explicit metadata for the synthetic catalogue. The product's category and
// system stay independent. Objects represent proposed links in this mock.
export const categories = {
  setup: {
    id: 'setup',
    name: '셋업',
    description: '도입하거나 변경한 대상이 운영 준비를 마쳤는지 확인합니다.',
  },
  ops: {
    id: 'ops',
    name: '운영',
    description: '설비와 공정을 정상 상태로 유지하고 점검 결과를 인계합니다.',
  },
  incident: {
    id: 'incident',
    name: '장애대응',
    description: '이상 원인을 파악하고 조치한 뒤 정상 복귀를 확인합니다.',
  },
}
export const objects = {
  machine: {
    id: 'machine',
    name: '설비',
    description: '설비와 부품, 알람 및 가동 상태를 다루는 업무입니다.',
  },
  process: {
    id: 'process',
    name: '공정',
    description: '공정 조건, 생산 실적, 자재와 계획을 관리하는 업무입니다.',
  },
  quality: {
    id: 'quality',
    name: '품질',
    description: '측정 신뢰도와 검사 결과, 품질 기준을 관리하는 업무입니다.',
  },
}
const subjectsByArea = {
  ems1: 'machine',
  ems2: 'machine',
  ems3: 'machine',
  ems4: 'machine',
  ems5: 'process',
  mes1: 'process',
  mes2: 'process',
  mes3: 'quality',
  mes4: 'process',
  mes5: 'process',
  fdc1: 'machine',
  fdc2: 'machine',
  fdc3: 'quality',
  fdc4: 'quality',
  fdc5: 'quality',
}
const mainClass = {
  shift: 'ops',
  incident: 'incident',
  regular: 'ops',
  transfer: 'setup',
  production: 'ops',
  anomaly: 'ops',
  analysis: 'incident',
  quality: 'incident',
}
// Representative names for the map. These also label the check and its generated tool.
const examples = {
  '검사 지그': ['등록', '수명 관리', '교체', '재사용 확인'],
  '조립 지그': ['등록', '수명 관리', '교체', '재사용 확인'],
  모듈: ['교체 준비'],
  '식각 조건': ['등록 검증'],
  '광학 센서': ['감도 교정'],
  '외관 검사': [, '결과 대조'],
  '압력 경보': [, , '원인 확인'],
  '설비 배정': [, , '오류 대응'],
}
const standard = ['초기 기준 검토', '변경 확인', '오류 원인 분석', '교대 인계']
const procedures = {
  EMS: ['가동 전 확인', '정기 점검', '이상 대응', '이력 검토'],
  MES: ['초기 기준 설정', '일일 대조', '불일치 대응', '마감 확인'],
  FDC: ['감시 기준 설정', '이상 감시', '경보 분석', '이력 비교'],
}
export function makePlant(core, tools) {
  const all = { ...core }
  const parameter = (name, example, type = 'string') => ({ name, example, type })
  const from = (job, key) => ({ kind: 'result', job, key })
  const fixed = (value) => ({ kind: 'constant', value })
  const person = (id, name, description, deps = []) => ({ id, name, description, deps })
  const task = (id, name, api, inputs) => ({ id, name, api, inputs, description: tools[api].description })
  const add = (area, action, name, inputs, outputs, description) => {
    const id = area.id + '_' + action
    tools[id] = {
      name,
      service: area.name,
      area: area.id,
      version: 1,
      method: 'GET',
      path: '/v1/' + area.id + '/' + action.replaceAll('_', '/'),
      description,
      inputs,
      outputs: {
        ...outputs,
        siteName: parameter('사업장', '제1공장'),
        lineNo: parameter('라인', 'L-02'),
        recordedAt: parameter('측정 시각', '07:42'),
        state: parameter('처리 상태', '완료'),
        owner: parameter('관리 부서', area.name + '팀'),
        revision: parameter('기록 버전', '3', 'integer'),
        requestId: parameter('요청 ID', 'R-' + id.toUpperCase()),
      },
    }
    return id
  }
  const handover = add(
    { id: 'shared', name: '공통 업무' },
    'shift',
    '근무조 조회',
    { lineNo: parameter('라인', 'L-02') },
    {
      shiftId: parameter('근무조 ID', 'D-2'),
      leader: parameter('인수자', '김도윤'),
      startsAt: parameter('시작 시간', '08:00'),
    },
    '라인 기준으로 다음 교대 담당자와 인계 시간을 확인합니다.',
  )
  let seq = 0
  for (const [areaIndex, area] of Object.values(AREAS).entries()) {
    if (area.core)
      all[area.core] = {
        ...core[area.core],
        area: area.id,
        category: mainClass[area.core],
        object: subjectsByArea[area.id],
      }
    const code = area.id.toUpperCase(),
      topic = area.name
    const target = parameter('대상 ID', code + '-024'),
      klass = parameter('분류 코드', code + '-02')
    const request = parameter('확인 번호', 'CK-' + code)
    const targetOp = add(
      area,
      'targets',
      topic + ' 대상 조회',
      { lineNo: parameter('라인', 'L-02') },
      {
        targetId: target,
        category: klass,
        zone: parameter('구역', 'B-2'),
      },
      '근무 라인에서 ' + topic + ' 대상과 관리 구역을 확인합니다.',
    )
    const logOp = add(
      area,
      'history',
      topic + ' 이력 조회',
      { targetId: target },
      {
        recordId: parameter('기록 ID', 'REC-' + code),
        previous: parameter('이전 판정', '정상'),
        period: parameter('조회 기간', '7일'),
      },
      '선택한 대상의 최근 일주일 이력과 직전 판정을 확인합니다.',
    )
    const teamOp = add(
      area,
      'owners',
      topic + ' 담당자 조회',
      { caseId: request },
      {
        teamId: parameter('담당 팀', code + '-T1'),
        manager: parameter('담당자', '이민준'),
        due: parameter('조치 기한', '당일'),
      },
      '확인 번호에 배정된 담당자와 조치 기한을 가져옵니다.',
    )
    for (const [i, subject] of area.subjects.entries()) {
      const refCode = parameter('기준 ID', code + '-K' + (i + 1))
      const jig = jigs[subject]
      const displayed = jig
        ? parameter('누적 사용 횟수', jig.cycles, 'number')
        : parameter('확인 값', String(76 + i), 'number')
      const observe = add(
        area,
        'assets_' + (i + 1) + '_readings',
        subject + (jig ? ' 사용 횟수 조회' : ' 현황 조회'),
        { targetId: target },
        {
          reading: displayed,
          tag: parameter('항목 코드', 'TG-0' + i),
          quality: parameter('데이터 품질', '유효'),
        },
        jig
          ? subject + '의 누적 사용 횟수와 집계 시각을 확인합니다.'
          : subject + ' 항목의 최근 값과 수집 품질을 확인합니다.',
      )
      const rules = add(
        area,
        'assets_' + (i + 1) + '_rules',
        subject + (jig ? ' 수명 기준 조회' : ' 기준 조회'),
        { category: klass },
        {
          ruleId: refCode,
          high: jig ? parameter('허용 사용 횟수', jig.limit, 'number') : parameter('상한', '88', 'number'),
          low: jig ? parameter('최초 사용 횟수', '0', 'number') : parameter('하한', '65', 'number'),
        },
        jig
          ? subject + '의 허용 사용 횟수와 해당 기준 번호를 확인합니다.'
          : subject + ' 항목의 최신 관리 범위와 기준 식별자를 확인합니다.',
      )
      for (let k = 0; k < 4; k++) {
        if (area.core && i === 0 && k === 0) continue
        seq++
        const codeNo = String(seq).padStart(3, '0')
        const label = examples[subject]?.[k] || (areaIndex % 5 > 2 ? standard : procedures[area.system])[k]
        const name = subject + ' ' + label
        const decision = add(
          area,
          'assets_' + (i + 1) + '_checks_' + (k + 1),
          name + ' 결과',
          { value: displayed, ruleId: refCode },
          {
            caseId: request,
            result: parameter('판정', '정상'),
            memo: parameter('검토 사항', '기준 범위 이내'),
          },
          '입력 값과 적용 기준으로 ' + name + ' 판정 내용을 조회합니다.',
        )
        const id = 'work' + codeNo
        const before = [
          person('begin', '작업 조건 확인', name + '에 필요한 작업 조건과 담당 라인을 확인합니다.'),
          task('target', '대상 확인', targetOp, { lineNo: fixed('L-02') }),
          task('rules', '적용 기준 확인', rules, { category: from('target', 'category') }),
        ]
        const check = [
          task('signal', '현재 값 조회', observe, { targetId: from('target', 'targetId') }),
          task('compare', '기준 대조', decision, {
            value: from('signal', 'reading'),
            ruleId: from('rules', 'ruleId'),
          }),
          task('past', '과거 이력 확인', logOp, { targetId: from('target', 'targetId') }),
        ]
        const hasNext = seq % 7 !== 0 && seq !== 1
        const after = [
          task('owner', '담당자 확인', teamOp, { caseId: from('compare', 'caseId') }),
          person('review', '검토 내역 기록', '기준과 대조한 결과를 기록하고 인계할 사항을 정리합니다.', [
            'compare',
            'past',
          ]),
          ...(!hasNext
            ? []
            : [task('next', '다음 근무조 확인', handover, { lineNo: from('target', 'lineNo') })]),
          person('finish', '인계 확인', name + ' 결과를 담당자에게 전달하고 인계 사항을 확인합니다.', [
            'review',
            'owner',
            ...(hasNext ? ['next'] : []),
          ]),
        ]
        all[id] = {
          id,
          area: area.id,
          object: subjectsByArea[area.id],
          category: ['setup', 'ops', 'incident', 'ops'][k],
          name,
          system: area.system,
          version: 1 + (seq % 7),
          entry: 'compare',
          description: subject + '의 현황과 적용 기준을 대조해 ' + label + ' 결과를 담당자에게 인계합니다.',
          stages: [
            { id: 's0', name: '대상 선정', jobs: before },
            { id: 's1', name: label, jobs: check },
            { id: 's2', name: '결과 인계', jobs: after },
          ],
        }
        if (jig) describeJig(all[id], subject, k)
        if (id === 'work009') all[id].scopes = [{ id: 'equipment', role: '정기 점검 대상' }]
      }
    }
  }
  for (const proc of Object.values(all)) assignJobSemantics(proc)
  return all
}
