const manual = (id, name, desc) => ({ id, name, desc })
const query = (id, name, desc, api, path, inputs, outputs) => ({
  id,
  name,
  desc,
  api,
  path,
  inputs,
  outputs,
})
const operations = [
  [
    '점검 준비',
    manual('prepare', '교대 정보 확인', '교대 시간과 담당자, 인계받은 특이 사항을 확인합니다.'),
    query(
      'eq',
      '점검 설비 조회',
      '이번 교대조가 점검할 설비를 확인합니다.',
      '점검 대상 설비 조회',
      '/v1/equipment',
      [['factoryId', '공장 ID', null, '실행 공장', 'FAB-01']],
      [
        ['equipmentId', '설비 ID', 'EQP-1042'],
        ['model', '설비 모델', 'P-120'],
      ],
    ),
    query(
      'base',
      '점검 기준 조회',
      '설비 모델별로 확인해야 할 최소 알람 등급을 불러옵니다.',
      '모델별 점검 기준',
      '/v1/checks/criteria',
      [['model', '설비 모델', 'eq', 'model', 'P-120']],
      [
        ['minLevel', '최소 등급', 'WARN'],
        ['interval', '점검 주기', '8h'],
      ],
    ),
  ],
  [
    '설비 상태 확인',
    query(
      'state',
      '설비 상태 조회',
      '점검 대상 설비의 최근 가동 상태를 조회합니다.',
      '현재 가동 상태',
      '/v1/equipment/state',
      [['equipmentId', '설비 ID', 'eq', 'equipmentId', 'EQP-1042']],
      [
        ['state', '가동 상태', 'RUN'],
        ['uptime', '가동 시간', '12h'],
      ],
    ),
    query(
      'alarm',
      '발생 알람 조회',
      '점검 대상 설비에 현재 발생한 알람을 조회합니다.',
      '설비 알람 조회',
      '/v1/alarms/active',
      [
        ['equipmentId', '설비 ID', 'eq', 'equipmentId', 'EQP-1042'],
        ['level', '알람 등급', 'base', 'minLevel', 'WARN'],
      ],
      [
        ['alarmId', '알람 ID', 'AL-2048'],
        ['alarmCode', '알람 코드', 'W204'],
      ],
    ),
    query(
      'history',
      '알람 이력 조회',
      '선택한 알람의 발생 시간과 최근 조치 이력을 조회합니다.',
      '알람 이력 조회',
      '/v1/alarms/history',
      [['alarmId', '알람 ID', 'alarm', 'alarmId', 'AL-2048']],
      [
        ['eventTime', '발생 시간', '07:42'],
        ['count', '발생 횟수', '3'],
      ],
    ),
  ],
  [
    '이상 조치',
    query(
      'guide',
      '조치 기준 조회',
      '알람 코드에 맞는 조치 방법과 담당 부서를 조회합니다.',
      '알람별 조치 기준',
      '/v1/guides',
      [['code', '알람 코드', 'alarm', 'alarmCode', 'W204']],
      [
        ['guide', '조치 방법', '온도 센서 점검'],
        ['group', '담당 부서', '설비운영팀'],
      ],
    ),
    manual(
      'record',
      '조치 결과 기록',
      '조치 기준과 발생 이력을 확인한 후 실제 처리 내용과 후속 조치를 기록합니다.',
    ),
  ],
  [
    '점검 결과 정리',
    manual('recheck', '미조치 항목 확인', '다음 교대에 전달할 미조치 항목과 담당자를 확인합니다.'),
    manual('report', '점검 결과 작성', '점검한 설비와 주요 알람, 조치 내역을 정리합니다.'),
  ],
  [
    '교대 인계',
    manual('share', '인계 사항 전달', '다음 교대 담당자와 특이 사항 및 미조치 항목을 공유합니다.'),
    manual('finish', '인계 완료 확인', '인수자의 확인 여부를 확인하고 교대 점검을 마칩니다.'),
  ],
]
const longStages = Array.from({ length: 40 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0') + '호기'
  return [
    n + ' 정기 점검',
    {
      ...operations[1][1],
      id: 'eq' + i,
      inputs: [['equipmentId', '설비 ID', null, '고정값', 'EQP-10' + String(i + 1).padStart(2, '0')]],
    },
    manual('done' + i, '점검 결과 확인', n + '의 가동 상태를 확인하고 점검 결과를 기록합니다.'),
  ]
})
function procedure(name, desc, stages, initial, open) {
  return {
    name,
    desc,
    initial,
    open,
    stages: stages.map(([label, ...jobs], i) => ({ id: 's' + i, label, jobs })),
  }
}
export const initialProcedures = [
  procedure(
    '교대 전 설비 점검',
    '교대 전 설비 상태와 알람을 확인하고 조치 내역을 인계합니다.',
    operations,
    'alarm',
    ['s0', 's1', 's2'],
  ),
  procedure(
    '일일 시스템 점검',
    '시스템의 연결 상태와 데이터 수집 현황을 점검합니다.',
    [
      [
        '시스템 연결 확인',
        query(
          'health',
          '서비스 상태 조회',
          '등록된 서비스의 연결 상태를 확인합니다.',
          '서비스 상태 조회',
          '/v1/health',
          [['system', '시스템', null, '실행 시스템', 'EMS']],
          [
            ['status', '상태', '정상'],
            ['latency', '응답 시간', '65ms'],
          ],
        ),
        manual('h1', '연결 상태 확인', '서비스의 응답 시간과 연결 상태를 확인합니다.'),
      ],
      [
        '수집 상태 확인',
        manual('h2', '누락 데이터 점검', '전날 수집된 데이터에 누락된 항목이 없는지 확인합니다.'),
      ],
      ['결과 정리', manual('h3', '점검 결과 공유', '점검 결과와 발견한 이상을 담당자에게 공유합니다.')],
    ],
    'health',
    ['s0', 's1', 's2'],
  ),
  procedure('설비 정기 점검', '설비 40대의 상태를 순서대로 확인합니다.', longStages, 'eq0', ['s0']),
  procedure(
    '신규 공정 횡전개',
    '검증된 공정 조건을 대상 설비에 적용할 준비를 합니다.',
    [
      [
        '사전 검토',
        manual('n1', '대상 설비 선정', '공정 조건과 모델이 일치하는 설비를 선택합니다.'),
        manual('n2', '적용 조건 확인', '기준 공정의 검증된 조건을 확인합니다.'),
      ],
      ['결과 확인', manual('n3', '검토 결과 기록', '적용 범위와 검토 결과를 기록합니다.')],
    ],
    'n1',
    ['s0', 's1'],
  ),
]
export const flatten = (proc) =>
  proc.stages.flatMap((s, i) =>
    s.jobs.map((job, j) => ({ ...job, num: i + 1 + '.' + (j + 1), stage: s.id, stageName: s.label })),
  )
export const targetsFor = (all, job) =>
  all.flatMap((other) =>
    (other.inputs || [])
      .filter((v) => v[2] === job.id)
      .map((v) => ({ job: other, input: v, output: job.outputs.find((o) => o[0] === v[3]) })),
  )
export const num = (n) => String(n).padStart(2, '0')
