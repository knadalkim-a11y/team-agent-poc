import { ops, displayApi, diagnosis, response, plan, rawPlan } from './model.mjs'

// Rules, the graph and the trial all use these immutable step descriptors.
// Execution is acyclic. A transfer is a property of a usable path, never
// evidence by itself that the next action was run.
export const STOP = 'end'
export const firstApi = (p) => (p.kind === 'status' ? 'input' : 'lookup')
export const routed = (p) =>
  p.kind === 'status' || (p.kind !== 'proof' && Object.keys(p.routes || {}).length > 0)
export const samples = [
  ['abnormal', '이상'],
  ['normal', '정상'],
  ['empty', '결과 없음'],
  ['fail', '호출 실패'],
]
export const codes = ['E104', 'E207', 'E310']
export const fieldText = (key, values = [], unit = '') => ({ key, values, unit, type: 'text' })
const numeric = (key, unit = '') => ({ key, unit, type: 'number', values: [] })
export const countField = numeric('결과 건수', '건')
const statusOutput = {
  input: [fieldText('가동 상태', ['이상', '정상']), numeric('진동값', 'mm/s'), fieldText('설비 ID')],
  lookup: [
    fieldText('알람 코드', codes),
    fieldText('심각도', ['경고', '주의', '관심']),
    numeric('발생 횟수', '회'),
  ],
  result: [
    fieldText('조치 방법', ['기준점 재설정', '센서 커넥터 확인', '이송축 간섭 확인']),
    fieldText('담당반', ['보전 1반', '보전 2반', '설비기술반']),
  ],
}
export function jobsFor(p) {
  const x = p.kind === 'status',
    w = p.kind === 'sheet',
    l = p.kind === 'raw',
    h = p.kind === 'proof'
  const out = x ? '설비 상태 조회' : w ? '점검표 가져오기' : l ? '분석할 로그 준비' : '점검 증빙 첨부'
  const list = [
    {
      key: 'input',
      title: out,
      no: '1.1',
      type: x ? 'api' : 'input',
      stage: 1,
      api: x ? '설비 가동 상태 조회' : '',
    },
    ...(h
      ? []
      : [
          {
            key: 'lookup',
            title: x ? '알람 이력 조회' : w ? ops[p.op].label + ' 조회' : '로그 분석',
            no: x ? '2.1' : '1.2',
            type: 'api',
            stage: x ? 2 : 1,
            api: x ? '최근 알람 이력 조회' : displayApi(p),
          },
          {
            key: 'result',
            title: x ? '조치 방법 조회' : w ? '점검 결과표 만들기' : '오류별 조치 이력 조회',
            no: x ? '2.2' : '2.1',
            type: w ? 'table' : 'api',
            stage: 2,
            api: x ? '알람별 조치 기준 조회' : l ? '오류별 과거 조치 조회' : '',
          },
        ]),
    {
      key: 'review',
      title: x
        ? '담당자 확인'
        : w
          ? '담당자 확인 및 인계'
          : l
            ? '분석 결과 확인 및 인계'
            : '점검표 확인 및 인계',
      no: x ? '2.3' : h ? '2.1' : '2.2',
      type: 'manual',
      stage: 2,
    },
  ]
  return list
}
export function jobOf(p, key) {
  return jobsFor(p).find((x) => x.key === key)
}
export function jobName(p, key, short = false) {
  const step = jobOf(p, key)
  return key === STOP ? '여기서 종료' : step ? (short ? '' : step.no + ' ') + step.title : '작업 확인 필요'
}
export function fieldsFor(p, k) {
  if (p.kind === 'status') return statusOutput[k] || []
  if (p.kind === 'sheet' && k === 'lookup') {
    return p.fields.map((name) =>
      fieldText(
        name,
        {
          '조치 내용': ['센서 위치 조정', '구동부 윤활', '벨트 장력 조정', '이송축 점검', '전원부 점검'],
          '최근 보전일': [],
          위험도: ['관심', '주의', '경고'],
          담당반: ['보전 1반', '보전 2반', '설비기술반'],
          담당자: ['김보전', '오지훈', '박서연'],
          '알람 코드': codes,
          '발생 원인': ['위치 편차', '센서 응답 지연', '서보 과부하'],
        }[name],
      ),
    )
  }
  if (p.kind === 'raw' && k === 'lookup') return [fieldText('오류 코드', codes), fieldText('분석 보고서')]
  if (p.kind === 'raw' && k === 'result') return [fieldText('원인'), fieldText('조치 방법')]
  if (k === 'result') return [fieldText('점검 결과표')]
  return []
}
export const predicates = (p, k) => [...fieldsFor(p, k).filter((f) => f.key !== '분석 보고서'), countField]
export const operators = (f) =>
  f?.type === 'number'
    ? [
        ['gte', '이상 ≥'],
        ['gt', '초과 >'],
        ['eq', '같음 ='],
        ['lt', '미만 <'],
        ['lte', '이하 ≤'],
        ['neq', '다름 ≠'],
      ]
    : [
        ['eq', '같음'],
        ['neq', '다름'],
        ['contains', '포함'],
        ['notContains', '미포함'],
      ]
export const multiRows = (p, k) =>
  p.kind !== 'status' && (k === 'lookup' || (p.kind === 'raw' && k === 'result'))
export function targets(p, k, type = 'ok') {
  const jobs = jobsFor(p),
    idx = jobs.findIndex((j) => j.key === k)
  const dest = jobs
    .slice(idx + 1)
    .filter((j) => j.type === 'manual' || p.kind === 'status' || (type === 'ok' && j === jobs[idx + 1]))
  return [...dest.map((s) => [s.key, s.no + ' ' + s.title]), [STOP, '여기서 종료']]
}
export function makeCondition(p, k, field, stepIndex = 0) {
  const options = predicates(p, k),
    f = options.find((x) => x.key === field) || options[0]
  const numerical = f.type === 'number'
  const value =
    f.key === '최근 보전일'
      ? '2026-12-15'
      : f.key === '진동값'
        ? '5'
        : f.key === '발생 횟수'
          ? '3'
          : numerical
            ? '2'
            : f.values[stepIndex % f.values.length] || ''
  return { field: f.key, op: numerical ? 'gte' : 'eq', value, match: 'any', to: targets(p, k)[0][0] }
}
export function defaults(p, k) {
  const x = p.kind === 'status',
    api = jobOf(p, k)?.type === 'api'
  const dest = targets(p, k)[0]?.[0] || STOP
  const special = x && k === 'input'
  return {
    mode: special ? 'branch' : k === 'review' || (x && k === 'result') ? 'end' : 'next',
    next: dest,
    otherwise: STOP,
    empty: special ? 'review' : p.kind !== 'status' && api ? 'review' : STOP,
    fail: special ? 'review' : STOP,
    local: false,
    omit: [],
    rules: api ? [makeCondition(p, k)] : [],
  }
}
export function policy(p, k) {
  return { ...defaults(p, k), ...p.routes?.[k] }
}
export function setRule(p, k, part) {
  const before = policy(p, k),
    after = { ...before, ...part }
  return { ...p, routes: { ...(p.routes || {}), [k]: after } }
}
export const resetStep = (p, k) => {
  const next = { ...p.routes }
  delete next[k]
  return { ...p, routes: next }
}
export const symbol = {
  eq: '=',
  neq: '≠',
  gt: '>',
  gte: '≥',
  lt: '<',
  lte: '≤',
  contains: '포함',
  notContains: '미포함',
}
const unitLabel = (f) => (f?.unit ? (f.unit === 'mm/s' ? ' ' : '') + f.unit : '')
export const conditionLabel = (c, p, k) => {
  const f = predicates(p, k).find((f) => f.key === c.field)
  const multi = multiRows(p, k) && c.field !== '결과 건수'
  return (
    (multi ? (c.match === 'all' ? '모두 · ' : '하나라도 · ') : '') +
    c.field +
    ' ' +
    symbol[c.op] +
    ' ' +
    (c.value || '값 선택') +
    unitLabel(f)
  )
}
export function complement(p, k, s) {
  if (s.rules.length === 1) {
    const r = s.rules[0],
      f = predicates(p, k).find((f) => f.key === r.field)
    if (!multiRows(p, k) && f?.values?.length === 2 && r.op === 'eq' && f.values.includes(r.value))
      return f.key + ' = ' + f.values.find((v) => v !== r.value)
  }
  return '그 외 결과'
}
export function stepsOut(p, k) {
  const cfg = policy(p, k),
    job = jobOf(p, k)
  if (!job || job.type === 'manual' || cfg.mode === 'end') return []
  if (job.type !== 'api') return [{ id: 'ok', to: cfg.next, text: '완료', kind: 'ok' }]
  const ok =
    cfg.mode === 'next'
      ? [{ id: 'ok', to: cfg.next, text: '성공', kind: 'ok' }]
      : [
          ...cfg.rules.map((rule, i) => ({
            id: 'match' + i,
            to: rule.to,
            text: conditionLabel(rule, p, k),
            kind: 'match',
            rule,
          })),
          { id: 'other', to: cfg.otherwise, text: complement(p, k, cfg), kind: 'other' },
        ]
  return [
    ...ok,
    { id: 'empty', to: cfg.empty, text: '결과 없음', kind: 'empty' },
    { id: 'fail', to: cfg.fail, text: '호출 실패', kind: 'fail' },
  ]
}
export function grouped(p, k) {
  const groups = []
  for (const e of stepsOut(p, k)) {
    let v = groups.find((b) => b.to === e.to)
    if (!v) {
      v = { to: e.to, list: [], normal: false }
      groups.push(v)
    }
    v.list.push(e)
    if (!['fail', 'empty'].includes(e.kind)) v.normal = true
  }
  return groups
}
export function validatePolicy(p, k) {
  const cfg = policy(p, k)
  if (cfg.mode === 'end') return ''
  if (cfg.mode === 'branch') {
    const seen = new Set()
    if (!cfg.rules.length) return '조건을 한 개 이상 추가하세요.'
    for (const [i, c] of cfg.rules.entries()) {
      const f = predicates(p, k).find((f) => f.key === c.field)
      if (!f) return i + 1 + '번째 조건에서 사용할 결과 열을 다시 선택하세요.'
      if (!operators(f).some(([v]) => v === c.op)) return '비교 방법을 다시 선택하세요.'
      const raw = String(c.value ?? '').trim()
      if (
        !raw ||
        (f.type === 'number' &&
          (!Number.isFinite(Number(raw)) ||
            (c.field === '결과 건수' && (!Number.isInteger(Number(raw)) || Number(raw) < 0))))
      )
        return i + 1 + '번째 조건의 비교값을 확인하세요.'
      const id = JSON.stringify([c.field, c.op, f.type === 'number' ? Number(raw) : raw, c.match])
      if (seen.has(id)) return i + 1 + '번째 조건이 앞선 조건과 같습니다. 값을 변경하거나 제거하세요.'
      seen.add(id)
    }
  }
  if (
    stepsOut(p, k).some(
      (e) =>
        !targets(p, k, ['fail', 'empty'].includes(e.kind) ? 'exception' : 'ok').some((x) => x[0] === e.to),
    )
  )
    return '실행할 수 있는 후속 작업을 다시 선택하세요.'
  if (p.kind === 'sheet' && k === 'lookup' && !p.fields.length) return '받을 결과 열을 선택하세요.'
  return ''
}
export function graphReachable(p, first = 'input') {
  const keys = new Set(),
    queue = [first]
  while (queue.length) {
    const k = queue.shift()
    if (!k || keys.has(k) || k === STOP) continue
    keys.add(k)
    queue.push(...stepsOut(p, k).map((e) => e.to))
  }
  return keys
}
export function transferable(p, k, to) {
  if (to === STOP) return []
  if (p.kind === 'status') {
    if (to === 'lookup') return ['설비 ID']
    if (to === 'result') return k === 'lookup' ? ['알람 코드'] : []
    if (to === 'review') return fieldsFor(p, k).map((x) => x.key)
  }
  if (k === 'input')
    return p.kind === 'sheet'
      ? ['설비 ID', ...(p.date && ops[p.op].date ? ['기준일'] : [])]
      : p.kind === 'raw'
        ? ['원본 파일', '설비 ID']
        : ['점검 증빙']
  if (p.kind === 'raw' && k === 'lookup')
    return to === 'result' ? ['오류 코드'] : ['오류 코드', ...(p.sendReport ? ['분석 보고서'] : [])]
  return fieldsFor(p, k).map((x) => x.key)
}
export function transfer(p, k, to) {
  if (!to || to === STOP) return []
  const cfg = policy(p, k)
  if (cfg.local || cfg.mode === 'end') return []
  return transferable(p, k, to).filter((f) => !cfg.omit?.includes(f))
}
export function fieldsOut(p, k) {
  return [
    ...new Set(
      grouped(p, k)
        .filter((g) => g.normal)
        .flatMap((g) => transfer(p, k, g.to)),
    ),
  ]
}
export function nextInputHint(p, k, to) {
  if (to === STOP || to === 'review') return ''
  if (p.kind === 'status') return to === 'lookup' ? '설비 ID는 수행 입력 사용' : '알람 코드는 별도 입력'
  if (p.kind === 'sheet' && to === 'result') return '원본 점검표만 사용'
  if (p.kind === 'raw' && to === 'result') return '오류 코드는 별도 입력'
  return ''
}
export function compare(a, c, f) {
  if (a === undefined || a === null || a === '') return false
  const numeric = f?.type === 'number'
  const v = numeric ? Number(a) : String(a).trim(),
    w = numeric ? Number(c.value) : String(c.value).trim()
  if (numeric && (!Number.isFinite(w) || !Number.isFinite(v))) return false
  switch (c.op) {
    case 'eq':
      return v === w
    case 'neq':
      return v !== w
    case 'gt':
      return v > w
    case 'gte':
      return v >= w
    case 'lt':
      return v < w
    case 'lte':
      return v <= w
    case 'contains':
      return String(v).includes(String(w))
    case 'notContains':
      return !String(v).includes(String(w))
    default:
      return false
  }
}
// Empty and failed calls never fall through to a numeric or text comparison.
export function decide(p, k, answer) {
  const cfg = policy(p, k),
    edges = stepsOut(p, k)
  const issue = validatePolicy(p, k)
  if (issue) return { id: 'blocked', to: STOP, text: issue, explain: issue, blocked: true, fields: [] }
  const finish = (e, why, extra = {}) => ({
    ...e,
    explain: why,
    fields: ['empty', 'fail', 'stop'].includes(e.id) ? [] : transfer(p, k, e.to),
    ...extra,
  })
  if (!edges.length)
    return finish(
      { id: 'stop', to: STOP, text: '여기서 종료' },
      answer.state === 'fail'
        ? '호출 실패로 이 작업에서 멈췄습니다.'
        : answer.state === 'empty'
          ? '결과가 없어 여기서 마칩니다.'
          : '이 작업에서 마치도록 설정했습니다.',
    )
  if (answer.state === 'fail' || answer.state === 'empty') {
    const edge = edges.find((e) => e.kind === answer.state)
    if (edge)
      return finish(
        edge,
        answer.state === 'fail'
          ? 'API가 응답하지 않아 실패 경로를 선택했습니다.'
          : '호출은 성공했지만 결과가 0건입니다.',
      )
  }
  if (cfg.mode === 'next' || jobOf(p, k).type !== 'api')
    return finish(
      edges[0],
      edges[0].to === STOP
        ? '작업에 성공하면 여기서 마치도록 설정했습니다.'
        : '작업을 완료해 다음 순서로 진행합니다.',
    )
  const rows = answer.rows
  for (const edge of edges.filter((e) => e.rule)) {
    const rule = edge.rule,
      f = predicates(p, k).find((v) => v.key === rule.field)
    const obs = rule.field === '결과 건수' ? [rows.length] : rows.map((row) => row[rule.field])
    const n = obs.filter((a) => compare(a, rule, f)).length
    if (n > 0 && (rule.match !== 'all' || n === obs.length)) {
      const val =
        obs.length === 1 ? rule.field + ' ' + obs[0] + unitLabel(f) : obs.length + '건 중 ' + n + '건 일치'
      return finish(edge, val + ' · ' + (Number(edge.id.slice(5)) + 1) + '번째 조건 일치', { matched: n })
    }
  }
  return finish(
    edges.find((e) => e.kind === 'other'),
    '맞는 조건이 없어 나머지 결과 경로를 선택했습니다.',
  )
}
export function capabilities(p, k) {
  const job = jobOf(p, k)
  return job?.type === 'api' || job?.type === 'table'
}
export const samplesFor = (p, k) =>
  p.kind === 'status' && k === 'input'
    ? samples
    : [
        ['ok', '조회 성공'],
        ['empty', '결과 없음'],
        ['fail', '호출 실패'],
      ]
export function sampleInput(p, k, scenario) {
  const status = p.kind === 'status',
    first = status && k === 'input'
  return {
    scenario: scenario || (first ? 'abnormal' : 'ok'),
    equipment: p.equipment || 'EQ-0007',
    state: scenario === 'normal' ? '정상' : '이상',
    vibration: scenario === 'normal' ? '1.4' : '7.2',
    code: p.code || 'E104',
    count: '3',
    importance: '경고',
    team: '보전 1반',
    day: '2026-12-21',
    multiline: 'E104, E207',
  }
}
function stringCodes(s) {
  return [
    ...new Set(
      String(s || '')
        .split(/[\s,·]+/)
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean),
    ),
  ].slice(0, 50)
}
export function descriptors(p, k, form) {
  const first = p.kind === 'status' && k === 'input'
  if (p.kind === 'sheet' && k === 'lookup' && !form.equipment?.trim()) return '설비 ID를 입력하세요.'
  if (
    p.kind === 'sheet' &&
    k === 'lookup' &&
    p.date &&
    ops[p.op].date &&
    (!form.day || !Number.isFinite(Date.parse(form.day + 'T00:00:00Z')))
  )
    return '기준일을 입력하세요.'
  if (first && (!form.equipment?.trim() || form.equipment.length > 72)) return '설비 ID를 입력하세요.'
  if (
    first &&
    !['fail', 'empty'].includes(form.scenario) &&
    (String(form.vibration).trim() === '' ||
      !Number.isFinite(Number(form.vibration)) ||
      Number(form.vibration) < 0)
  )
    return '진동값을 0 이상으로 입력하세요.'
  if (p.kind === 'status' && k === 'lookup' && !form.equipment?.trim()) return '설비 ID를 입력하세요.'
  if (
    p.kind === 'status' &&
    k === 'lookup' &&
    form.scenario === 'ok' &&
    (!Number.isInteger(Number(form.count)) || Number(form.count) < 1 || Number(form.count) > 100)
  )
    return '발생 횟수는 1~100 사이로 입력하세요.'
  if (p.kind === 'status' && k === 'result' && !form.code?.trim()) return '알람 코드를 입력하세요.'
  if (p.kind === 'raw' && k === 'result' && !stringCodes(form.multiline).length)
    return '오류 코드를 입력하세요.'
  return ''
}
export function scopeOf(p, kind, key) {
  const jobs = jobsFor(p),
    pick = jobOf(p, key) || jobs[0]
  const scoped =
    kind === 'job' ? [pick] : kind === 'stage' ? jobs.filter((j) => j.stage === pick.stage) : jobs
  return {
    kind,
    entry: scoped[0].key,
    keys: scoped.map((j) => j.key),
    title: kind === 'job' ? '작업 ' + pick.no : kind === 'stage' ? pick.stage + '단계' : '전체 절차',
  }
}
export function responseFor(p, k, form, opts = {}) {
  const { d, t, r, standalone = false, previous } = opts
  const j = jobOf(p, k),
    state = form.scenario,
    api = j.type === 'api'
  const x = p.kind === 'status',
    sheet = p.kind === 'sheet',
    raw = p.kind === 'raw'
  const from = previous?.decision.fields || []
  const values = previous?.answer.rows || []
  const columns = {}
  let rows = [],
    calls = api ? 1 : 0
  const first = x && k === 'input'
  if (j.type === 'manual') {
    return {
      state: 'manual',
      rows: [],
      calls: 0,
      columns: Object.fromEntries(
        from.map((name) => [
          name,
          values
            .map((o) => o[name])
            .filter((a) => a !== undefined && a !== null && a !== '')
            .slice(0, 4)
            .join(', '),
        ]),
      ),
      note: p.note || '결과를 확인하고 의견을 남겨 주세요.',
    }
  }
  if (x) {
    if (first) {
      columns['설비 ID'] = form.equipment.trim()
      rows = [{ '가동 상태': form.state, 진동값: Number(form.vibration), '설비 ID': columns['설비 ID'] }]
    } else if (k === 'lookup') {
      columns['설비 ID'] = from.includes('설비 ID') ? values[0]?.['설비 ID'] : form.equipment.trim()
      rows = [{ '알람 코드': form.code, 심각도: form.importance, '발생 횟수': Number(form.count) }]
    } else {
      const code = from.includes('알람 코드') ? values[0]?.['알람 코드'] : form.code.trim().toUpperCase()
      columns['알람 코드'] = code
      rows = [{ '조치 방법': diagnosis(code)[1], 담당반: form.team }]
    }
  } else if (k === 'input') {
    columns['이번 파일'] = sheet ? '점검표 1개' : (d?.files.length || 0) + '개'
    rows = sheet
      ? (t?.valid || []).map((v) => ({ '설비 ID': v.id, ...(t.date ? { 기준일: v.day } : {}) }))
      : raw
        ? [{ '원본 파일': columns['이번 파일'], '설비 ID': d?.equipment }]
        : [{ '점검 증빙': columns['이번 파일'] }]
  } else if (sheet && k === 'lookup') {
    if (standalone) {
      columns['설비 ID'] = form.equipment.trim()
      if (p.date && ops[p.op].date) columns['기준일'] = form.day
      const safeDay = columns['기준일']
      const data = response({
        id: columns['설비 ID'],
        day: safeDay && Number.isFinite(Date.parse(safeDay + 'T00:00:00Z')) ? safeDay : '',
      })
      rows = [Object.fromEntries(p.fields.map((f) => [f, data[f]]))]
    } else {
      calls = t?.number || 0
      columns['대상'] = t?.valid.length + '행 · ' + calls + '회'
      rows = (t?.valid || []).map((v) => {
        const value = response(v)
        return Object.fromEntries(p.fields.map((f) => [f, value[f]]))
      })
    }
  } else if (sheet && k === 'result') {
    const used = from.length || standalone
    columns['원본 행'] = (t?.all.length || 0) + '행'
    columns['결과를 붙인 행'] = (used ? t?.valid.length || 0 : 0) + '행'
    columns['붙일 결과'] = standalone ? p.fields.join(' · ') : from.join(' · ') || '없음'
    rows = [
      {
        '점검 결과표':
          (t?.all.length || 0) + '행 · ' + (used ? (standalone ? p.fields : from).join(' · ') : '원본만'),
      },
    ]
  } else if (raw && k === 'lookup') {
    columns['원본 파일'] = (d?.files.length || 0) + '개'
    columns['설비 ID'] = d?.equipment || form.equipment
    rows = (r?.codes || []).map((code) => ({ '오류 코드': code, '분석 보고서': '분석_보고서.txt' }))
  } else if (raw && k === 'result') {
    const requested = from.includes('오류 코드')
      ? values.map((v) => v['오류 코드'])
      : stringCodes(form.multiline)
    calls = requested.length
    columns['오류 코드'] = requested.join(' · ')
    rows = requested.map((c) => ({ 원인: diagnosis(c)[0], '조치 방법': diagnosis(c)[1] }))
  }
  if (api && (state === 'fail' || state === 'empty')) return { state, rows: [], columns, calls }
  return { state: api && rows.length === 0 ? 'empty' : 'ok', rows, columns, calls }
}
export function runDecision(p, k, form, opts) {
  const answer = responseFor(p, k, form, opts)
  const decision = decide(p, k, answer)
  return { key: k, answer, decision }
}
export function readyTrace(p, d, forms, scope) {
  const t = plan(p, d),
    r = rawPlan(p, d)
  let key = scope.entry,
    steps = [],
    last = null
  const seen = new Set()
  while (key && key !== STOP && scope.keys.includes(key) && !seen.has(key)) {
    seen.add(key)
    const sample = forms[key] || sampleInput(p, key)
    const form = { ...sample }
    if (p.kind === 'status' && key === 'lookup' && scope.entry === 'input')
      form.equipment = forms.input?.equipment ?? p.equipment
    const item = runDecision(p, key, form, {
      d,
      t,
      r,
      previous: last,
      standalone: key === scope.entry && scope.kind !== 'all',
    })
    if (
      p.kind === 'raw' &&
      key === 'review' &&
      p.sendReport &&
      steps.some((a) => a.key === 'lookup' && a.answer.state === 'ok' && a.decision.to === 'result') &&
      !policy(p, 'lookup').local &&
      !policy(p, 'lookup').omit.includes('분석 보고서')
    ) {
      item.answer.columns['분석 보고서'] = '분석_보고서.txt'
      item.answer.direct = '1.2 로그 분석'
    }
    steps.push(item)
    if (item.decision.blocked || item.answer.state === 'manual') break
    last = item
    key = item.decision.to
  }
  const end = steps.at(-1),
    outside = end && end.decision.to !== STOP && !scope.keys.includes(end.decision.to)
  return {
    steps,
    outside,
    next: end?.decision.to || STOP,
    calls: steps.reduce((a, v) => a + v.answer.calls, 0),
  }
}
export function auditFrom(p, scope, trace, manual = false, retries = 0) {
  const dt = new Date()
  return {
    id: dt.getTime(),
    title: p.title,
    kind: p.kind,
    when: dt.toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }),
    routed: true,
    scope: scope.title,
    calls: trace.calls + retries,
    retry: retries,
    status: trace.steps.some((a) => a.answer.state === 'fail')
      ? manual
        ? '실패 후 확인'
        : '실패'
      : scope.kind === 'job'
        ? '작업 시험 완료'
        : trace.outside
          ? '범위 확인 완료'
          : manual
            ? '확인 완료'
            : '종료',
    steps: trace.steps.map((a) => ({
      title: jobName(p, a.key),
      state: a.answer.state,
      rule: a.decision.id,
      to: jobName(p, a.decision.to),
      delivered: scope.keys.includes(a.decision.to) ? a.decision.fields.length : 0,
    })),
    outside: trace.outside,
  }
}
