import { scenarioLinks } from './model/routes62.js'
// Authored examples for the synthetic EMS catalogue. An example identifier is
// not a binding, evidence of use or an instance in the current procedure.
export const jigs = {
  '검사 지그': { sampleTargetId: 'JIG-021', cycles: '9800', limit: '10000' },
  '조립 지그': { sampleTargetId: 'JIG-042', cycles: '19600', limit: '20000' },
}

const jigStandards = [
  {
    id: 'registration',
    name: '등록',
    role: '신규 등록 대상',
    start: '신규 지그 입고',
    finish: '관리 번호 부여와 수명 기준 등록',
    description: '입고한 지그의 식별 번호와 적용 라인을 확인하고 최초 사용 횟수와 수명 기준을 등록합니다.',
    compare: '등록 기준 대조',
    check: '신규 지그의 초기 사용 횟수와 같은 번호로 등록된 이력이 있는지 확인합니다.',
    review: '지그 정보 등록',
    action: 'register',
    criterion: '등록한 지그 번호, 적용 라인, 최초 사용 횟수와 수명 기준을 기록합니다.',
    handoff: '수명 관리 담당자에게 등록한 지그 번호와 기준을 전달합니다.',
  },
  {
    id: 'lifetime',
    name: '수명 관리',
    role: '수명 관리 대상',
    start: '정기 사용 횟수 집계',
    finish: '남은 사용 횟수 확인과 교체 필요 여부 기록',
    description: '누적 사용 횟수와 관리 기준을 대조해 지그 교체가 필요한지 판단합니다.',
    compare: '잔여 수명 대조',
    check: '같은 지그의 누적 사용 횟수와 허용 횟수를 비교해 남은 횟수를 확인합니다.',
    review: '교체 필요 여부 판정',
    action: 'assess',
    criterion: '남은 사용 횟수와 다음 점검 전 예상 사용량을 대조해 교체 사유와 시점을 기록합니다.',
    handoff: '교체가 필요하면 지그 번호와 잔여 수명, 희망 일정을 보전 담당자에게 전달합니다.',
  },
  {
    id: 'replacement',
    name: '교체',
    role: '교체 대상',
    start: '품종 전환, 수명 도래 또는 이상 접수',
    finish: '기존 지그와 대체 지그의 번호 및 교체 사유 기록',
    description: '교체할 지그와 대체 지그를 확인하고 교체 전후의 관리 번호와 사유를 기록합니다.',
    compare: '교체 기준 대조',
    check: '기존 지그의 사용 이력과 수명 기준을 확인하고 요청 사유를 대조합니다.',
    review: '지그 교체 및 이력 등록',
    action: 'replace',
    criterion: '기존 지그와 대체 지그의 관리 번호를 구분해 교체 사유, 시각, 작업자를 남깁니다.',
    handoff: '회수한 지그의 번호와 교체 사유를 재사용 검토 담당자에게 전달합니다.',
  },
  {
    id: 'reuse',
    name: '재사용 확인',
    role: '재사용 검토 대상',
    start: '회수 지그의 재사용 검토 요청',
    finish: '점검 결과와 재사용 승인 또는 보류 사유 기록',
    description: '회수한 지그의 남은 수명과 이전 교체 사유를 검토해 재사용 가능 여부를 기록합니다.',
    compare: '재사용 기준 대조',
    check: '허용 횟수 이내인지 확인하고 직전 교체 사유와 점검 기록을 대조합니다.',
    review: '재사용 여부 판정',
    action: 'assess',
    criterion: '잔여 수명과 상태 점검 결과를 근거로 승인 또는 보류 사유를 남깁니다.',
    handoff: '검토한 지그 번호, 재사용 판정과 보관 위치를 관리 담당자에게 전달합니다.',
  },
]

export function describeJig(proc, subject, k) {
  const s = jigStandards[k]
  Object.assign(proc, {
    sampleTargetId: jigs[subject].sampleTargetId,
    sampleUsageCount: s.id === 'registration' ? '0' : jigs[subject].cycles,
    standardId: 'jig-' + s.id,
    standardName: '지그 ' + s.name,
    scopes: [{ id: 'jig', role: s.role }],
    startText: s.start,
    finishText: s.finish,
    description: s.description,
    ...(s.id === 'replacement' ? { category: 'ops', purposes: ['ops', 'setup', 'incident'] } : {}),
  })
  const detail = {
    begin: ['지그와 담당 라인 확인', '현물에 표시된 번호와 요청서의 지그 번호, 담당 라인을 대조합니다.'],
    target: ['지그 선택', '요청한 라인에서 관리 번호가 일치하는 지그를 선택합니다.'],
    rules: ['수명 기준 조회', '지그 분류에 적용되는 허용 사용 횟수와 기준 번호를 확인합니다.'],
    signal: ['사용 횟수 조회', '대상 지그의 누적 사용 횟수와 집계 시각을 확인합니다.'],
    compare: [s.compare, s.check],
    past: ['이전 점검 이력 조회', '같은 관리 번호로 기록한 최근 점검일과 이전 판정을 확인합니다.'],
    review: [s.review, s.criterion, s.action],
    finish: ['결과 인계', s.handoff],
  }
  for (const stage of proc.stages)
    for (const job of stage.jobs) {
      const info = detail[job.id]
      if (!info) continue
      const [name, criterion, action] = info
      Object.assign(job, { name, criterion })
      if (action) job.action = action
    }
}

// A verb describes what the placement achieves. Whether it calls a tool is
// independent. Only these authored fixture positions get defaults at creation.
const actions = {
  shift: {
    prep: 'confirm',
    record: 'record',
    recheck: 'assess',
    report: 'record',
    share: 'handoff',
    finish: 'confirm',
  },
  transfer: { recipe: 'assess', record: 'confirm' },
  incident: { receive: 'select', review: 'assess', reply: 'record' },
  anomaly: { alert: 'assess', match: 'assess' },
  production: { report: 'assess', check: 'confirm' },
  analysis: { report: 'record' },
  quality: { share: 'confirm' },
}
// A role selector belongs to a declared position. Reusing its API elsewhere
// never copies that role. Multiple matching roles require an explicit choice.
const roleSlots = {
  shift: {
    eq: 'equipment',
    base: 'equipment',
    run: 'equipment',
    alert: 'alarm',
    events: 'alarm',
    action: 'alarm',
  },
  transfer: { eq: 'equipment', run: 'equipment', recipe: 'recipe', alert: 'alarm' },
  incident: { alert: 'alarm', events: 'alarm' },
  production: { run: 'equipment', recipe: 'recipe', lot: 'lot', report: 'inspection' },
  analysis: { events: 'alarm', sensor: 'sensor', limit: 'sensor', action: 'alarm' },
  anomaly: { sensor: 'sensor', limit: 'sensor', alert: 'alarm' },
  quality: { lot: 'lot', report: 'inspection' },
}
const catalogueActions = {
  begin: 'confirm',
  target: 'select',
  rules: 'read',
  signal: 'read',
  compare: 'assess',
  past: 'read',
  owner: 'read',
  review: 'record',
  next: 'read',
  finish: 'handoff',
}
const roles = {
  shift: {
    prep: [['team', '교대 담당자']],
    record: [['alarm', '조치 기록 대상']],
    recheck: [['alarm', '긴급 인계 판단 근거']],
    report: [['equipment', '점검 결과 집계 대상']],
    share: [['alarm', '미조치 인계 항목']],
    finish: [['team', '인수 확인 담당자']],
  },
  transfer: {
    record: [
      ['equipment', '적용 대상'],
      ['recipe', '적용할 조건'],
    ],
  },
  incident: {
    receive: [['equipment', '대응 대상']],
    review: [['alarm', '재발 판단 근거']],
    reply: [['equipment', '조치 결과 기록 대상']],
  },
  anomaly: {
    match: [
      ['sensor', '이상 여부 판단 근거'],
      ['alarm', '대조할 경보 목록'],
    ],
  },
  production: {
    check: [
      ['lot', '마감 대상'],
      ['inspection', '마감 판단 근거'],
    ],
  },
  analysis: { report: [['equipment', '원인 분석 대상']] },
  quality: {
    base: [['criterion', '검사 판정 기준']],
    action: [['alarm', '조치 기준 조회 근거']],
    share: [
      ['lot', '조치 범위'],
      ['inspection', '판정 근거'],
    ],
  },
}
const catalogueRoles = {
  rules: [['criterion', '적용 기준']],
  compare: [['assessment', '기준 대조 결과']],
  owner: [['team', '조치 담당자']],
  review: [['assessment', '검토와 인계 판단 근거']],
  next: [['team', '다음 근무조']],
  finish: [['team', '결과 인수자']],
}
export function assignJobSemantics(proc) {
  const generated = proc.id.startsWith('work')
  const reviews = scenarioLinks.filter(
    ([from, job, , , , rule]) => from === proc.id && job === 'review' && rule.fromVersion === proc.version,
  )

  for (const { jobs } of proc.stages)
    for (const job of jobs) {
      const action = generated ? catalogueActions[job.id] : actions[proc.id]?.[job.id]
      job.action ??= action || (job.api ? 'read' : 'confirm')
      let entries = generated ? catalogueRoles[job.id] : roles[proc.id]?.[job.id]
      if (proc.id === 'regular' && !job.api) entries = [['equipment', '호기별 점검 대상']]
      if (
        generated &&
        proc.scopes?.length &&
        ['begin', 'target', 'signal', 'past', 'review'].includes(job.id)
      ) {
        entries = [...proc.scopes.map((t) => [t.id, t.role]), ...(entries || [])]
      }
      if (entries) job.roles = entries.map(([id, role]) => ({ id, role }))
      else if (generated && ['begin', 'target', 'signal', 'past'].includes(job.id)) job.roleSlot = 'primary'
      else job.roleSlot = proc.id === 'regular' ? 'equipment' : roleSlots[proc.id]?.[job.id]
      if (job.id === 'review' && reviews.length && !job.criterion) {
        job.action = 'assess'
        job.name = '인계 필요 여부 판정'
        job.criterion = reviews
          .map(
            ([, , , condition]) => '‘' + condition + '’ 조건에 해당하는지 판단하고 그 근거를 기록합니다.',
          )
          .join(' ')
      }
    }
}
