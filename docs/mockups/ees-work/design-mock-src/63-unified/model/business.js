import { scenarioLinks } from './routes62.js'

// Fixture declarations for 56. A route is a view of declared handoffs, never a path
// inferred from sharing a task, an operation, a factory, or a topic.
export const featuredByPurpose = {
  setup: ['transfer', 'work008', 'work101', 'work062', 'work241', 'work004', 'work012'],
  ops: ['shift', 'regular', 'anomaly', 'production', 'work136', 'work001', 'work013'],
  incident: ['incident', 'analysis', 'quality', 'work025', 'work185', 'work010', 'work002'],
}
const subjects = {
  jig: ['지그', '생산과 검사 과정에서 제품의 위치를 잡고 고정하는 관리 대상'],
  team: ['담당자', '업무를 담당하거나 인계받는 사람과 근무조'],
  criterion: ['관리 기준', '작업에 적용할 기준 번호와 허용 범위'],
  assessment: ['판정 결과', '작업 기준에 따른 판정과 검토 사유'],
  equipment: ['설비', '상태를 확인하거나 조건을 적용할 설비와 부품'],
  alarm: ['알람', '발생한 경보, 발생 이력과 교대 인계 사항'],
  recipe: ['공정 조건', '적용 대상 공정과 기준이 되는 조건'],
  sensor: ['센서', '측정한 신호와 센서별 허용 기준'],
  lot: ['생산 LOT', '생산 실적과 검사 결과를 대조할 묶음'],
  inspection: ['검사 결과', '품질 기준에 따라 확인할 항목과 판정 결과'],
  supply: ['자재', '공정 투입에 필요한 원자재와 포장 자재'],
  order: ['작업 지시', '생산 일정과 설비 배정 정보'],
  energy: ['에너지', '설비 가동에 필요한 전력과 유틸리티'],
}
export const topics = Object.fromEntries(
  Object.entries(subjects).map(([id, [name, note]]) => [id, { id, name, note }]),
)
const areaSubject = {
  ems1: 'equipment',
  ems2: 'alarm',
  ems3: 'equipment',
  ems4: 'equipment',
  ems5: 'energy',
  mes1: 'recipe',
  mes2: 'lot',
  mes3: 'inspection',
  mes4: 'supply',
  mes5: 'order',
  fdc1: 'sensor',
  fdc2: 'sensor',
  fdc3: 'sensor',
  fdc4: 'inspection',
  fdc5: 'sensor',
}
// A role describes a type of information. Actual equipment and case identifiers are
// resolved from the run evidence only, not from an example in an API specification.
const namedRoles = {
  shift: { equipment: '점검 대상', alarm: '인계 판단 근거' },
  transfer: { recipe: '적용할 조건', equipment: '적용 대상', alarm: '초기 상태 확인' },
  incident: { alarm: '접수한 경보', equipment: '대응 대상' },
  anomaly: { sensor: '감시 대상', alarm: '대조할 경보 목록', equipment: '센서가 설치된 설비' },
  regular: { equipment: '호기별 점검 대상' },
  production: {
    lot: '실적 집계 단위',
    recipe: '등록 기준',
    inspection: '마감 검증',
    equipment: '가동 현황',
  },
  analysis: { sensor: '측정 근거', equipment: '분석 대상', alarm: '발생 이력' },
  quality: { inspection: '판정 근거', lot: '검토 대상' },
}
// Suggested roles for the synthetic catalogue, by area and business purpose.
// Named workflows and explicit draft fields override these examples. No role
// is inferred in the production system or from the wording of an API.
const catalogueRoles = {
  ems1: { setup: '가동 준비 대상', ops: '점검 대상', incident: '이상 설비' },
  ems2: { setup: '동작 검증', ops: '관측 항목', incident: '대응 근거' },
  ems3: { setup: '가동 전 확인', ops: '보전 대상', incident: '이상 부품' },
  ems4: { setup: '초기 구성', ops: '변경 부품', incident: '원인 분석' },
  ems5: { setup: '초기 사용 기준', ops: '사용량 추적', incident: '이상 부하' },
  mes1: { setup: '등록 기준', ops: '조건 대조', incident: '불일치 분석' },
  mes2: { setup: '실적 기준', ops: '집계 단위', incident: '불일치 추적' },
  mes3: { setup: '검사 기준', ops: '결과 대조', incident: '판정 근거' },
  mes4: { setup: '초기 자재 기준', ops: '변경 자재', incident: '오류 추적' },
  mes5: { setup: '기준 검토', ops: '변경 확인', incident: '오류 분석' },
  fdc1: { setup: '감시 기준', ops: '실시간 감시', incident: '경보 근거' },
  fdc2: { setup: '편차 기준', ops: '편차 감시', incident: '이상 분석' },
  fdc3: { setup: '교정 대상', ops: '신호 감시', incident: '경보 발생원' },
  fdc4: { setup: '관리 기준', ops: '변화 추적', incident: '원인 검토' },
  fdc5: { setup: '수집 기준', ops: '수집 상태', incident: '오류 추적' },
}
export function rolesOf(proc) {
  if (proc.scopes) return proc.scopes.map(({ id, role, status }) => ({ ...topics[id], role, status }))
  return Object.entries(
    namedRoles[proc.id] || {
      [areaSubject[proc.area] || 'equipment']: catalogueRoles[proc.area]?.[proc.category] || '확인 대상',
    },
  ).map(([id, role]) => ({ ...topics[id], role }))
}
const conditions = {
  shift: ['근무 교대 전', '미조치 항목 전달과 인수 확인'],
  transfer: ['검증한 공정의 적용 요청', '대상 설비별 적용 가능 여부 기록'],
  incident: ['긴급 알람 접수', '대응 내용 기록과 현장 공유'],
  analysis: ['원인 분석 요청 접수', '분석 결과와 후속 조치 공유'],
  anomaly: ['감시 신호 수신', '측정값과 알람을 대조해 이상 여부 판정'],
  regular: ['호기별 정기 점검일 도래', '40개 호기 보전 이력과 다음 일정 확인'],
  production: ['일일 마감 시각 도래', 'LOT별 생산 실적과 품질 지표 확정'],
  quality: ['검사 결과 이상 접수', '조치 방향과 적용 범위 공유'],
}
export function limits(proc) {
  const fallback = {
    setup: '신규 적용 또는 변경 요청',
    ops: '점검 일정 또는 확인 요청',
    incident: '이상 징후 접수',
  }
  const [start, finish] = conditions[proc.id] || [fallback[proc.category], '검토 내역 기록과 인계 확인']
  return { start: proc.startText || start, finish: proc.finishText || finish }
}
// Each fixture rule is pinned to the two published revisions. A second condition
// between the same procedures must provide its own stable identifier.
export function link(from, job, to, condition, meaning, { id, version, fromVersion, toVersion }) {
  if (!id || ![version, fromVersion, toVersion].every((v) => Number.isInteger(v) && v > 0))
    throw Error('Incomplete handoff rule identity')
  return { id, version, fromVersion, toVersion, from, job, to, condition, meaning }
}
export const rules = [
  link(
    'transfer',
    'record',
    'shift',
    '적용 승인 후 첫 교대',
    '적용이 승인된 설비를 첫 교대의 점검 대상으로 지정합니다.',
    { id: 'transfer-shift', version: 1, fromVersion: 4, toVersion: 3 },
  ),
  link(
    'shift',
    'recheck',
    'incident',
    '긴급 대응 필요',
    '미조치 알람을 담당자가 긴급으로 판정하면 설비 번호와 알람 이력을 첨부해 인계를 요청합니다.',
    { id: 'shift-incident', version: 1, fromVersion: 3, toVersion: 5 },
  ),
  link(
    'incident',
    'review',
    'analysis',
    '원인 분석 필요',
    '최근 이력만으로 원인이 확인되지 않으면 센서 측정값과 이상 이력을 함께 분석합니다.',
    { id: 'incident-analysis', version: 1, fromVersion: 5, toVersion: 7 },
  ),
  link(
    'anomaly',
    'match',
    'incident',
    '긴급 경보로 판정',
    '측정값과 감시 알람을 대조한 담당자가 긴급 대응을 요청합니다.',
    { id: 'anomaly-incident', version: 1, fromVersion: 2, toVersion: 5 },
  ),
  link(
    'work101',
    'finish',
    'production',
    '공정 기준 적용 완료',
    '검증한 식각 조건을 적용한 생산분을 마감할 때 실적을 대조합니다.',
    { id: 'work101-production', version: 1, fromVersion: 4, toVersion: 6 },
  ),
  link(
    'production',
    'check',
    'quality',
    '검사 기준 이탈',
    '마감 중 검사 기준을 벗어난 생산 LOT를 분리해 검토를 요청합니다.',
    { id: 'production-quality', version: 1, fromVersion: 6, toVersion: 3 },
  ),
  link(
    'incident',
    'reply',
    'shift',
    '복구 확인 후 다음 교대',
    '복구 기준을 별도로 확인한 설비를 다음 교대에서 재점검합니다.',
    { id: 'incident-shift', version: 1, fromVersion: 5, toVersion: 3 },
  ),
  link(
    'regular',
    'check39',
    'analysis',
    '보전 이력 이상',
    '마지막 호기의 보전 이력에 이상이 있으면 담당자가 원인 분석을 요청합니다.',
    { id: 'regular-analysis', version: 1, fromVersion: 2, toVersion: 7 },
  ),
  ...scenarioLinks.map((entry) => link(...entry)),
]
if (new Set(rules.map((r) => r.id)).size !== rules.length) throw Error('Duplicate handoff rule identifier')
export const tracks = [
  { id: 'equipment', name: '설비 가동과 대응', steps: ['transfer', 'shift', 'incident'] },
  { id: 'signal', name: '센서 경보 조사', steps: ['anomaly', 'incident', 'analysis'] },
  { id: 'quality', name: '생산 마감과 품질', steps: ['work101', 'production', 'quality'] },
  { id: 'return', name: '복구 후 재점검', steps: ['incident', 'shift'] },
  { id: 'maintenance', name: '정기 점검 후 분석', steps: ['regular', 'analysis'] },
]
export const rulesFor = (from, to, registry = rules) =>
  registry.filter((r) => r.from === from && r.to === to)
export const ruleFor = (from, to, id, registry = rules) => {
  const matches = rulesFor(from, to, registry)
  return id ? matches.find((r) => r.id === id) : matches.length === 1 ? matches[0] : undefined
}
export const trackFor = (from, to) =>
  tracks.find((t) => t.steps.some((p, i) => p === from && (!to || t.steps[i + 1] === to)))
export const related = (id) => rules.filter((r) => r.from === id || r.to === id)
export const dispatch = 'shift-incident'

// These are synthetic times and observations. Handoff request and receiving run are
// separate facts. Incoming work opens only after receipt. Completion is not verification.
export const evidence = [
  {
    id: 'observed',
    time: '07:47',
    title: '알람 2건 관측',
    label: '알람 관측',
    pid: 'shift',
    job: 'alert',
    source: '발생 알람 조회 · 1차와 2차',
    detail: '같은 설비에서 온도 경보와 유량 경보가 확인됐습니다.',
    pending: '두 알람을 한 장애로 처리할지 미확인',
  },
  {
    id: 'requested',
    time: '07:52',
    title: '긴급 판정과 인계 요청',
    label: '인계 요청',
    pid: 'shift',
    job: 'recheck',
    source: '담당자 판정 · 인계 요청 H-12',
    detail: '미조치 경보 두 건을 긴급으로 판정해 한 요청에 첨부했습니다.',
    pending: '대응 부서의 접수 여부 미확인',
  },
  {
    id: 'received',
    time: '07:55',
    title: '장애 1건으로 접수',
    label: '장애 접수',
    pid: 'incident',
    job: 'receive',
    source: '요청 H-12 · 접수 INC-07',
    detail: '대응 담당자가 두 건을 장애 한 건으로 접수하고 대응 회차를 열었습니다.',
    pending: '현장 조치 결과 미확인',
  },
  {
    id: 'reported',
    time: '08:18',
    title: '조치 완료 보고',
    label: '조치 보고',
    pid: 'incident',
    job: 'reply',
    source: '설비운영팀 · 현장 조치 기록',
    detail: '냉각수 유량을 조정하고 조치 완료를 보고했습니다. 설비 복구 여부는 재측정으로 확인합니다.',
    pending: '온도와 유량이 정상 범위로 돌아왔는지 미확인',
  },
  {
    id: 'verified',
    time: '08:27',
    title: '정상 범위 복귀 확인',
    label: '복구 확인',
    pid: 'incident',
    job: 'reply',
    source: '설비 재측정 · 검증 기록 V-9',
    detail: '같은 설비에서 온도와 유량을 다시 측정해 두 값이 모두 기준 범위에 들어온 것을 확인했습니다.',
    pending: '측정 기록만으로 조치와 복구 사이의 인과관계를 확정할 수 없음',
  },
]
export function caseAt(id) {
  const cursor = evidence.findIndex((e) => e.id === id)
  const i = cursor < 0 ? evidence.length - 1 : cursor
  return {
    index: i,
    event: evidence[i],
    prior: evidence.slice(0, i + 1),
    requested: i >= 1,
    received: i >= 2,
    reported: i >= 3,
    verified: i >= 4,
    request: i >= 1 ? 'H-12' : null,
    ticket: i >= 2 ? 'INC-07' : null,
    toRun: i >= 2 ? 'R008' : null,
    action: ['판정 전', '접수 대기', '대응 중', '완료 보고', '완료 보고'][i],
    state: i === 4 ? '정상 범위 복귀' : '복구 미확인',
  }
}
export const resource = {
  factory: 'FAB-01',
  system: 'EMS',
  id: 'EQP-1042',
  name: '냉각 장치',
  model: 'P-120',
}

// Enrich only the complete, pinned fixture. Draft previews have no case history.
export function addBusiness(index, run, address, add, relate) {
  const used = new Map(index.procedures.flatMap((p) => rolesOf(p).map((t) => [t.id, t])))
  for (const t of used.values()) add('topic:' + t.id, 'topic', t.name)
  for (const p of index.procedures) {
    const wid = address.procedure(p)
    for (const t of rolesOf(p))
      relate(wid, 'INVOLVES', 'topic:' + t.id, wid + '.scope.' + t.id, { role: t.role })
  }
  for (const r of rules) {
    const a = index.procs[r.from],
      b = index.procs[r.to]
    if (a?.version !== r.fromVersion || b?.version !== r.toVersion) continue
    const id = 'gate:' + r.id
    add(id, 'gate', r.condition, {
      criterion: r.meaning,
      version: r.version,
      fromVersion: r.fromVersion,
      toVersion: r.toVersion,
    })
    relate(address.position(a, r.job), 'ASSESSES', id, id + '.criterion')
    relate(id, 'MAY_START', address.procedure(b), id + '.onDecision')
  }
  if (
    !run ||
    !index.procs.incident ||
    run.id !== 'R041' ||
    run.procedure.id !== 'shift' ||
    run.procedure.version !== 3 ||
    index.procs.incident.version !== 5
  )
    return
  const rid = 'run:' + run.id
  add('asset:sample01', 'asset', '점검 설비 예시')
  relate('asset:sample01', 'INSTANCE_OF', 'topic:equipment', 'asset:sample01.registry')
  relate(rid, 'OBSERVED_ON', 'asset:sample01', rid + '.target')
  for (const [i, name] of ['온도 경보', '유량 경보'].entries()) {
    const event = 'observation:' + (i + 1)
    add(event, 'observation', name)
    relate(address.attempt(run.id, 'alert/' + (i + 1)), 'OBSERVED', event, event + '.record')
  }
  add('decision:urgent', 'decision', '긴급 대응 필요')
  for (const e of ['observation:1', 'observation:2'])
    relate(e, 'BASIS_FOR', 'decision:urgent', e + '.assessment')
  relate('decision:urgent', 'EVALUATES', 'gate:' + dispatch, 'decision:urgent.policy')
  add('request:H-12', 'request', '인계 요청 H-12')
  relate('decision:urgent', 'REQUESTED', 'request:H-12', 'request:H-12.decision')
  relate(rid, 'SENT', 'request:H-12', rid + '.handoff')
  add('case:INC-07', 'case', '이상 알람 접수 건')
  relate('request:H-12', 'RECEIVED_AS', 'case:INC-07', 'case:INC-07.receipt')
  add('run:R008', 'run', '이상 알람 대응 #008', { example: true })
  relate('run:R008', 'SNAPSHOT_OF', address.procedure(index.procs.incident), 'run:R008.snapshot')
  relate('case:INC-07', 'HANDLED_BY', 'run:R008', 'case:INC-07.response')
  relate('run:R008', 'OBSERVED_ON', 'asset:sample01', 'run:R008.target')
  add('report:01', 'report', '현장 조치 완료 보고')
  relate('run:R008', 'REPORTED', 'report:01', 'run:R008.report')
  add('verification:V-9', 'verification', '복구 기준 충족')
  relate('report:01', 'CHECKED_BY', 'verification:V-9', 'verification:V-9.request')
  relate('verification:V-9', 'CHECKS', 'asset:sample01', 'verification:V-9.asset')
}

export const normalizeSearch = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/\s/g, '')
export function lookupJob(index, proc, q) {
  const key = normalizeSearch(q)
  if (!key) return undefined
  return index.byProc[proc.id].find(({ job, tid }) => {
    const api = tid && index.tasks[tid].operation
    return (
      job.no === key ||
      job.stageNo + '.' === key ||
      [job.name, job.stageName, api?.name, api?.path].some((v) => normalizeSearch(v).includes(key))
    )
  })
}
export function browse(index, filters = {}, pins = []) {
  const { query, subject, system, saved, purpose } = filters
  const key = normalizeSearch(query)
  const order = Object.values(featuredByPurpose).flat()
  function rank(p) {
    const i = order.indexOf(p.id)
    return i < 0 ? order.length : i
  }
  return index.procedures
    .filter(
      (p) =>
        (!purpose || (p.purposes || [p.category]).includes(purpose)) &&
        (!subject || rolesOf(p).some((t) => t.id === subject)) &&
        (!system || p.system === system) &&
        (!saved || pins.includes(p.id)),
    )
    .flatMap((proc) => {
      const match =
        !key ||
        [proc.name, proc.system, proc.standardName, ...rolesOf(proc).map((t) => t.name)].some((v) =>
          normalizeSearch(v).includes(key),
        )
      const hit = key && lookupJob(index, proc, key)
      return match || hit ? [{ proc, hit: !match ? hit?.job : undefined }] : []
    })
    .sort((a, b) => Number(Boolean(a.hit)) - Number(Boolean(b.hit)) || rank(a.proc) - rank(b.proc))
}

// Layout hints belong to the overview alone. No row or column implies a valid transition.
export const overviewRows = [
  ['transfer', 'shift', 'incident'],
  [null, 'anomaly', null],
  [null, 'regular', 'analysis'],
  ['work101', 'production', 'quality'],
]
export const allRoutes = { id: 'all', name: '전체 인계 경로', steps: overviewRows.flat().filter(Boolean) }
export const routeViews = [allRoutes, ...tracks]
export function routeSelection(id, pid, edge = '') {
  const track = routeViews.find((t) => t.id === id) || allRoutes
  const focus = track.steps.includes(pid) ? pid : track.steps[1]
  const gate = track === allRoutes && related(focus).find((g) => g.id === edge)
  return ['handoff', track.id, focus, gate?.id].filter(Boolean)
}

// A declared binding and a value actually used in one attempt are independent.
// Keep every match. Retries are never resolved by "last response".
export function deliveryRows(index, proc, run = null) {
  const snapshot =
    run && run.procedure.id === proc.id && run.procedure.version === proc.version ? run : null
  const rows = []
  for (const from of index.byProc[proc.id]) {
    const groups = []
    for (const link of from.consumers) {
      const target = link.to
      const field = index.tasks[from.tid].operation.outputs[link.key]
      const input = index.apis[target.api].inputs[link.input]
      const calls = snapshot?.byJob.get(target.id) || []
      const values = calls.flatMap((call) =>
        call.inputs
          .filter(
            (item) =>
              item.name === link.input && item.producer?.id === from.job.id && item.ref.key === link.key,
          )
          .map((i) => ({ source: i.producer, target: call, value: i.value })),
      )
      groups.push({ link, field, input, values })
    }
    if (groups.length) rows.push({ from, links: groups })
  }
  return rows
}
