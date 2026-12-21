import { screened } from '../connections/plan.js'
import { argumentsFor, rowsFromExample } from '../connections/preview.js'

export const defaults = { people: 6, hour: 14, line: 'A', shift: 'day' }
export const hours = [10, 14, 16]
export const period = (hour) => hour + ':00–' + (hour + 1) + ':00'
export const team = (shift) => (shift === 'day' ? '주간' : '야간')
const each = (field) => ({ result: { job_id: 'check', connection_id: 'source', field, mode: 'each' } })
const alarmBase = 'result.equipment[].alarms[]'
const isId = (value) => typeof value === 'string' && /^[A-Za-z0-9-]{1,32}$/.test(value)
const isTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const hasText = (value) => typeof value === 'string' && value.trim() !== ''

export const lessonsById = {
  rooms: {
    title: '빈 회의실 찾기',
    level: '입문 · 일상 업무',
    stage: '회의실 조회',
    task: '인원과 시간에 맞는 회의실 찾기',
    first: '회의실 목록 조회',
    second: '예약 현황 조회',
    follow: '회의실 선택',
    manual: '빈 회의실 중 한 곳을 골라 안내문 작성',
    source: () => 'rooms',
    list: 'rooms[]',
    keys: ['roomId', 'capacity'],
    rule: ({ people }) => ({ filters: [{ field: 'rooms[].capacity', op: 'gte', value: people }] }),
    ruleText: ({ people }) => '정원 ' + people + '명 이상인 회의실만 선택',
    inputs: ({ hour }) => ({ roomId: each('rooms[].roomId'), hour: { constant: hour } }),
    lookup: ({ roomId, hour }) => 'rooms/' + roomId + '/availability?hour=' + hour,
    label: ({ roomId }) => roomId + '호',
    validItem: ({ roomId, capacity }) => isId(roomId) && Number.isInteger(capacity) && capacity > 0,
    sourceText: ({ roomId, capacity }) => roomId + '호 · 정원 ' + capacity + '명',
    replyText: ({ roomId, hour, available }) =>
      roomId + '호 · ' + period(hour) + (available ? ' 사용 가능' : ' 예약됨'),
    columns: ['회의실', '정원', '예약 현황'],
    detail: ({ capacity }, result) => [
      capacity + '명',
      !result ? '좌석 부족' : result.available ? '사용 가능' : '예약됨',
    ],
    match: (reply) => reply.available,
    valid: (reply) => typeof reply.available === 'boolean',
    mapping: '회의실 번호',
  },
  equipment: {
    title: '설비 일상 점검',
    level: '실무 · EMS',
    stage: '점검 기록 조회',
    task: '점검 기록이 없는 설비 찾기',
    first: '설비 목록 조회',
    second: '점검 이력 조회',
    follow: '현장 점검표 대조',
    manual: '설비별로 확인할 내용 결정',
    source: ({ line }) => 'equipment?line=' + line,
    list: 'items[]',
    keys: ['eqId', 'status'],
    rule: () => ({ filters: [{ field: 'items[].status', op: 'eq', value: '가동' }] }),
    ruleText: ({ line }) => line + '라인에서 가동 중인 설비만 선택',
    inputs: ({ shift }) => ({ eqId: each('items[].eqId'), shift: { constant: shift } }),
    lookup: ({ eqId, shift }) => 'equipment/' + eqId + '/checks?shift=' + shift,
    label: ({ eqId }) => eqId,
    validItem: ({ eqId, status }) => isId(eqId) && ['가동', '대기', '정비 중'].includes(status),
    sourceText: ({ eqId, status }) => eqId + ' · ' + status,
    replyText: ({ eqId, shift, records }) =>
      eqId + ' · ' + team(shift) + ' 점검 기록 ' + (records[0]?.time || '없음'),
    columns: ['설비 번호', '상태', '점검 기록'],
    detail: ({ status }, result) => [
      status,
      !result ? '조회 제외' : result.records[0]?.time || '기록 없음',
    ],
    match: (reply) => !reply.records.length,
    valid: (reply) =>
      Array.isArray(reply.records) &&
      reply.records.every((r) => isTime(r.time)) &&
      (reply.paperTime === null || isTime(reply.paperTime)),
    mapping: '설비 번호',
  },
  alarms: {
    title: '설비 알람 장애 대응',
    tab: '설비 알람 대응',
    level: '심화 · EMS · 장애대응',
    stage: '알람 확인',
    task: '긴급 알람과 조치 방법 확인',
    first: '설비 알람 조회',
    second: '설비별 알람 조치 조회',
    follow: '담당 조직에 조치 요청',
    manual: '설비별 담당 조직과 조치 범위 결정',
    source: () => 'ems/equipment/alarms',
    list: alarmBase,
    keys: ['eqId', 'code', 'level'],
    parent: { eqId: 'result.equipment[].eqId' },
    rule: () => ({ filters: [{ field: alarmBase + '.level', op: 'gte', value: 3 }] }),
    ruleText: () => '알람 등급 3 이상',
    inputs: () => ({ eqId: each('result.equipment[].eqId'), code: each(alarmBase + '.code') }),
    lookup: ({ eqId, code }) => 'ems/equipment/' + eqId + '/alarms/' + code,
    label: ({ eqId, code }) => eqId + ' · ' + code,
    validItem: ({ eqId, code, level }) => isId(eqId) && isId(code) && Number.isInteger(level),
    sourceText: ({ eqId, code, level }) => eqId + ' · ' + code + ' · ' + level + '등급',
    replyText: ({ action, team }) => action + ' · ' + team,
    columns: ['설비 ID', '알람', '조치 방법'],
    detail: ({ code }, result) => [code, result.action],
    valid: (reply) => hasText(reply.action) && hasText(reply.team),
    mapping: '설비 ID와 알람 코드',
    question: '같은 A01 알람이라도 EQ-01과 EQ-02의 조치 방법이 다릅니다. 설비별 지침을 확인하세요.',
    decisions: ['설비별 조치 방법 확인', '보전 담당자와 추가 검토'],
    plans: ['설비별 담당 조직에 요청', '담당 조직과 우선순위 재검토'],
    after: ['설비 ID', '등급', '담당 조직'],
    afterRow: ({ item, reply }) => [item.eqId, item.level + '등급', reply.team],
    summary: (items) =>
      '등급 3 이상 알람 ' + items.length + '건의 담당 조직입니다. 설비별로 요청할 내용을 확인하세요.',
  },
  lots: {
    title: 'LOT별 공정 조건 검증',
    tab: 'LOT 검증',
    level: '심화 · APC · 운영',
    stage: '공정 조건 확인',
    task: '허용 범위를 벗어난 LOT 확인',
    first: 'LOT 공정 조건 조회',
    second: 'LOT 검토 대상 조회',
    follow: '후속 검토 계획 기록',
    manual: '검토 결과에 따라 재측정 계획 작성',
    source: () => 'apc/production/lots',
    list: 'data.lots[]',
    keys: ['lotId', 'temp', 'limits.min', 'limits.max', 'active'],
    rule: () => ({
      match: 'any',
      filters: [
        { field: 'data.lots[].temp', op: 'lt', other: 'data.lots[].limits.min' },
        { field: 'data.lots[].temp', op: 'gt', other: 'data.lots[].limits.max' },
      ],
    }),
    ruleText: () => 'LOT별 허용 온도 범위를 벗어난 값',
    inputs: () => ({ lotId: each('data.lots[].lotId') }),
    lookup: ({ lotId }) => 'apc/lot/' + lotId + '/review',
    label: ({ lotId }) => lotId,
    validItem: (item) =>
      isId(item.lotId) &&
      typeof item.active === 'boolean' &&
      [item.temp, item['limits.min'], item['limits.max']].every(Number.isFinite) &&
      item['limits.min'] <= item['limits.max'],
    sourceText: (item) =>
      item.lotId +
      ' · ' +
      item.temp +
      '℃ · 허용 ' +
      item['limits.min'] +
      '–' +
      item['limits.max'] +
      '℃ · ' +
      (item.active ? '활성' : '비활성'),
    replyText: ({ deviation, step }) => '편차 ' + (deviation > 0 ? '+' : '') + deviation + '℃ · ' + step,
    columns: ['LOT ID', '온도', '허용 범위'],
    detail: (item) => [item.temp + '℃', item['limits.min'] + '–' + item['limits.max'] + '℃'],
    valid: (reply) => hasText(reply.step) && Number.isFinite(reply.deviation),
    mapping: 'LOT ID',
    question:
      'LOT-104는 온도가 상한보다 5℃ 높고 현재 비활성 상태입니다. 나머지 LOT와 구분하여 검토합니다.',
    decisions: ['비활성 LOT는 별도 검토', '모두 담당 조직에 확인'],
    plans: ['공정 담당자와 재측정 일정 확인', '공정 조건부터 다시 검토'],
    after: ['LOT ID', '편차', '검토 방법'],
    summary: (items) => {
      const pending = items.filter(({ reply }) => reply.step === '검토 대기').length
      return (
        '재측정 요청 ' +
        (items.length - pending) +
        '개, 검토 대기 ' +
        pending +
        '개입니다. 실제 공정 설정은 바뀌지 않습니다.'
      )
    },
    afterRow: ({ item, reply }) => [
      item.lotId,
      (reply.deviation > 0 ? '+' : '') + reply.deviation + '℃',
      reply.step,
    ],
  },
}

// Only application-defined paths and the columns of a synthetic response become
// GETs. No URL, catalog entry, credentials or editable procedure is accepted.
export async function loadExample(key, options, read, signal) {
  const spec = lessonsById[key]
  const { people, hour, line, shift } = options
  if (
    !Object.hasOwn(lessonsById, key) ||
    ![2, 4, 6, 8, 10, 12].includes(people) ||
    !hours.includes(hour) ||
    !['A', 'B'].includes(line) ||
    !['day', 'night'].includes(shift)
  )
    throw Error()
  const source = spec.source(options)
  const first = await read('practice/' + source, undefined, signal)
  signal?.throwIfAborted()
  const fields = spec.keys.map((name) => ({ path: spec.parent?.[name] || spec.list + '.' + name }))
  const data = rowsFromExample({ example: first, result_path: spec.list, fields })
  const rule = spec.rule(options)
  const rows = data.map((row) => {
    const item = Object.fromEntries(fields.map(({ path }, i) => [spec.keys[i], row[path]]))
    if (!spec.validItem(item)) throw Error()
    return { row, item, label: spec.label(item), eligible: screened(rule, row) }
  })
  const selected = rows.filter((r) => r.eligible)
  // The fixed exercises always have candidates, even when none are available
  // or all checks are present. An empty or ambiguous source is not a result.
  if (!selected.length || new Set(rows.map((r) => r.label)).size !== rows.length) throw Error()
  const group = { items: selected }
  const inputs = spec.inputs(options)
  const requests = argumentsFor(inputs, () => group, 99)
  if (requests.length !== selected.length) throw Error()
  await Promise.all(
    requests.map(async (values, i) => {
      const path = spec.lookup(values)
      const reply = await read('practice/' + path, undefined, signal)
      if (!spec.valid(reply) || Object.entries(values).some(([k, v]) => reply[k] !== v)) throw Error()
      Object.assign(selected[i], { path, values, reply })
    }),
  )
  const matches = spec.match ? selected.filter(({ reply }) => spec.match(reply)) : selected
  return { source, first, rows, selected, matches, inputs }
}
