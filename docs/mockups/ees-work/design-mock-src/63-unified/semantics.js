// A small reviewed dictionary for this synthetic department only. Keys are contracts,
// not guesses made by comparing field names. Unknown ports stay unclassified.
import { APIS, AREAS } from './model/model.js'
import { rolesOf, topics } from './model/business.js'
import { scopeOf } from './scopes.js'

const definitions = [
  ['factory', '공장 ID', '공장', '사업장 코드', 'equipment.i.factoryId'],
  [
    'equipment',
    '설비 ID',
    '설비',
    '공장별 설비 대장',
    'equipment.o.equipmentId state.i.equipmentId alarm.i.equipmentId sensor.i.equipmentId pm.i.equipmentId recipe.i.equipmentId',
  ],
  ['model', '설비 모델', '설비', '설비 모델 목록', 'equipment.o.model criteria.i.model'],
  ['level', '알람 등급', '알람', '경보 등급표', 'criteria.o.minLevel rule.o.minLevel alarm.i.level'],
  ['alarm', '알람 ID', '알람', '발생 건별 식별자', 'alarm.o.alarmId history.i.alarmId'],
  ['code', '알람 코드', '알람', '경보 유형 코드표', 'alarm.o.alarmCode guide.i.code'],
  ['recipe', '공정 조건 ID', '공정 조건', 'MES 공정 기준', 'recipe.o.recipeId lot.i.recipeId'],
  ['lot', 'LOT ID', '생산 LOT', 'MES 생산 이력', 'lot.o.lotId report.i.lotId'],
  ['sensor', '센서 ID', '센서', 'FDC 센서 대장', 'sensor.o.sensorId rule.i.sensorId'],
  ['line', '라인', '생산 라인', '사업장별 생산 라인', 'shared_shift.i.lineNo'],
]
const dictionary = new Map()
const concepts = new Map()
function declare(api, side, key, id, name, subject, scope) {
  const op = APIS[api]
  if (!op?.[side + 's']?.[key]) throw Error('Missing semantic port ' + api + '.' + key)
  const port = [api, op.version, side, key].join('/')
  const info = { id, name, subject, scope, source: '합성 명세와 예시 업무 기준' }
  concepts.set(id, info)
  dictionary.set(port, info)
}
for (const [id, name, subject, scope, ports] of definitions) {
  for (const port of ports.split(' ')) {
    const [api, dir, key] = port.split('.')
    declare(api, dir === 'i' ? 'input' : 'output', key, id, name, subject, scope)
  }
}
export const standardMeanings = definitions.map(([id]) => concepts.get(id))
export function semanticOf(api, side, key, op) {
  const field = op?.[side + 's']?.[key]
  return field?.concept
    ? standardMeanings.find((c) => c.id === field.concept)
    : meaning(api, side, key, op?.version)
}
// These service families declare their identifier domains explicitly. A reading
// and a control limit are only comparable within the same measurement scope.
const assetSeries = new Map()
for (const area of Object.values(AREAS)) {
  area.subjects.forEach((_, index) => {
    for (const part of ['readings', 'rules', 'checks_1', 'checks_2', 'checks_3', 'checks_4'])
      assetSeries.set([area.id, 'assets', index + 1, part].join('_'), index + 1)
  })
}
for (const [id, op] of Object.entries(APIS)) {
  if (!AREAS[op.area]) continue
  const area = AREAS[op.area]
  const item = assetSeries.get(id)
  const subject = item ? area.subjects[Number(item) - 1] : area.name
  for (const side of ['input', 'output']) {
    for (const key of Object.keys(op[side + 's'])) {
      if (key === 'lineNo') declare(id, side, key, 'line', '라인', '생산 라인', '사업장별 생산 라인')
      if (['category', 'targetId', 'caseId'].includes(key)) {
        declare(
          id,
          side,
          key,
          op.area + '-' + key,
          op[side + 's'][key].name,
          area.name,
          area.system + ' · ' + area.name,
        )
      }
      if (item && ['ruleId', 'reading', 'value'].includes(key)) {
        const rule = key === 'ruleId'
        declare(
          id,
          side,
          key,
          [op.area, item, rule ? 'rule' : 'reading'].join('-'),
          rule ? '기준 ID' : '측정값',
          subject,
          area.name + ' · ' + subject,
        )
      }
    }
  }
}
export function meaning(api, side, key, version = APIS[api]?.version) {
  return dictionary.get([api, version, side, key].join('/'))
}
export function compatibility(from, output, to, input, apis = APIS) {
  const source = apis[from],
    target = apis[to]
  const a = source?.outputs[output],
    b = target?.inputs[input]
  const left = semanticOf(from, 'output', output, source)
  const right = semanticOf(to, 'input', input, target)
  if (!a || !b) return { status: 'blocked', message: '명세에 해당 항목이 없습니다.' }
  if (a.type !== b.type)
    return { status: 'blocked', message: '자료형이 다릅니다. ' + a.type + ' → ' + b.type }
  if (a.unit && b.unit && a.unit !== b.unit)
    return { status: 'blocked', message: '단위가 다릅니다. ' + a.unit + ' → ' + b.unit }
  if (!left || !right || !!a.unit !== !!b.unit)
    return {
      status: 'review',
      message: '항목의 의미가 등록되지 않았습니다. 단위와 적용 범위를 확인하세요.',
    }
  if (left.id !== right.id)
    return {
      status: 'blocked',
      message:
        left.name === right.name
          ? '적용 범위가 다릅니다. ' + left.scope + ' → ' + right.scope
          : left.name + '와 ' + right.name + '는 서로 다른 정보입니다.',
    }
  return { status: 'verified', message: left.name + ' · ' + left.scope, info: left }
}

const rules = {
  equipment: '점검 대상의 설비 ID와 모델을 설비 대장과 대조합니다.',
  state: '점검 대상의 가동 여부와 연속 가동 시간을 확인합니다.',
  criteria: '설비 모델에 맞는 최소 알람 등급과 점검 주기를 확인합니다.',
  alarm: '대상 설비와 조회 등급을 확인하고 알람 ID와 코드를 구분해 검토합니다.',
  history: '동일 알람의 발생 시각과 최근 발생 횟수를 확인합니다.',
  guide: '알람 코드에 맞는 조치 방법과 담당 부서를 확인합니다.',
  recipe: '대상 설비에 적용된 공정과 조건 ID를 기준서와 대조합니다.',
  pm: '최근 보전일과 작업 번호를 대조해 누락 여부를 확인합니다.',
  lot: '생산 LOT와 투입 수량을 실적 내역과 대조합니다.',
  sensor: '센서 ID와 측정값을 확인하고 측정 대상을 대조합니다.',
  rule: '해당 센서에 적용할 관리 상한과 경보 등급을 확인합니다.',
  report: '생산 LOT별 수율과 대표 불량 유형을 확인합니다.',
  shared_shift: '근무조와 책임자, 교대 시작 시각을 확인합니다.',
}
export function technicalRule(id, op) {
  return (
    rules[id] ||
    Object.values(op.outputs)
      .slice(0, 2)
      .map((x) => x.name)
      .join(' · ') + ' 항목을 조회 조건과 대조합니다.'
  )
}
const localRules = {
  'shift/alert': '점검 기준 이상의 알람을 선별해 이력용 ID와 조치용 코드를 확인합니다.',
  'incident/alert': '접수한 설비에서 긴급 등급 알람을 찾아 이력을 대조할 건을 선택합니다.',
  'transfer/alert': '전체 등급을 확인하고 공정 적용을 보류할 알람이 있는지 판단합니다.',
  'shift/prep': '교대 시각과 담당자를 대조하고 이전 근무자의 특이 사항을 확인합니다.',
  'shift/recheck': '각 미조치 항목에 담당 부서와 긴급 대응 여부를 기록합니다.',
  'shift/record': '담당 부서와 조치 시각, 미해결 사유가 조치 기록에 남았는지 확인합니다.',
  'shift/report': '설비별 알람 건수와 조치 결과가 점검표와 일치해야 합니다.',
  'shift/share': '인계 대상자와 전달 시각, 미조치 목록을 기록합니다.',
  'incident/receive': '보고서의 설비 번호와 현장 표기를 대조해 대상 설비를 확정합니다.',
  'incident/review': '재발 여부와 대응 순위를 정한 근거를 기록합니다.',
  'incident/reply': '조치 내용과 현장 담당자의 수신 여부를 기록합니다.',
  'transfer/record': '대상 설비별 적용 가능 여부와 보류 사유를 기록합니다.',
  'anomaly/match': '측정 시각과 알람 시각을 대조해 이상 여부와 판단 근거를 남깁니다.',
  'analysis/report': '원인별 근거와 후속 조치의 담당자를 기록합니다.',
  'quality/share': '품질 담당자와 합의한 조치 범위와 검토 일자를 남깁니다.',
  'production/check': '실적과 품질 지표의 차이를 확인하고 마감 여부를 기록합니다.',
  'shift/finish': '인수자가 미조치 항목과 담당 부서를 확인하면 인계를 마칩니다.',
}
export function criterion(place, task) {
  const { proc, job } = place
  const authored = job.criterion || localRules[proc.id + '/' + job.id] || task?.rule
  if (authored) return authored
  if (proc.id === 'regular')
    return String(job.stageNo).padStart(2, '0') + '호기의 보전 이력과 다음 점검일이 모두 기록되어야 합니다.'
  if (/^work[0-9]+$/.test(proc.id))
    return (
      {
        begin: '대상과 담당 라인을 대조한 뒤 작업을 시작해도 되는지 기록합니다.',
        review: '기준과 다른 항목마다 판단 이유와 후속 조치를 기록합니다.',
        finish: '결과를 전달받은 담당자와 남은 조치 항목을 기록합니다.',
      }[job.id] || job.description
    )
  return job.description
}
const named = new Set([
  'shift',
  'transfer',
  'incident',
  'anomaly',
  'production',
  'quality',
  'regular',
  'analysis',
])
export function subjectEvidence(proc) {
  const reviewed = named.has(proc.id) || Boolean(proc.scopes)
  return rolesOf(proc).map((t) => {
    const status = reviewed && t.status !== 'candidate' ? 'reviewed' : 'candidate'
    return {
      ...t,
      status,
      basis: status === 'reviewed' ? '절차에 지정한 역할' : '업무 영역과 목적에서 제안',
      ref: scopeOf.get(proc.id) || proc.area,
    }
  })
}
export const actionNames = {
  unspecified: '미지정',
  read: '조회',
  select: '선택',
  confirm: '확인',
  assess: '대조·판정',
  register: '등록',
  replace: '교체',
  record: '기록',
  handoff: '인계',
}
export const actionFor = ({ job }) => (Object.hasOwn(actionNames, job.action) ? job.action : 'unspecified')
// An empty explicit list clears all assignments. A declared position may
// reference a uniquely resolved procedure role, including its review status.
export function rolesAt({ proc, job }) {
  if (Array.isArray(job.roles))
    return job.roles.flatMap(({ id, role, status }) => {
      if (!topics[id] || !role?.trim()) return []
      const candidate = status === 'candidate'
      return [
        {
          ...topics[id],
          role,
          status: candidate ? 'candidate' : 'reviewed',
          basis: candidate ? '검토가 필요한 역할' : '작업에 지정한 역할',
          ref: proc.id + '/' + job.id,
        },
      ]
    })
  const kind = job.roleSlot
  if (!kind) return []
  const matches = subjectEvidence(proc).filter(
    (t) => (kind === 'primary' || t.id === kind) && (!job.role || job.role === t.role),
  )
  return matches.length === 1 ? matches : []
}
export const topicAt = (place) => rolesAt(place)[0]
// A reference in an instruction is a review lead, never an automatic binding.
export const readingEvidence = [
  {
    pid: 'anomaly',
    jid: 'alert',
    key: 'alarmCode',
    basis: '감시 목록 대조 기준에 알람 코드가 등장합니다.',
    source: '작업 완료 기준',
  },
]
export function portAddress(api, side, key, apis = APIS) {
  const a = apis[api],
    f = a?.[side + 's']?.[key]
  if (!f) return
  return side === 'input'
    ? { location: f.in || (a.method === 'GET' ? 'query' : 'body'), wire: f.wire_name || key }
    : { resultPath: a.result_path || '$', path: f.path || key }
}
