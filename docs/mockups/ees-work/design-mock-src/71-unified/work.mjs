// One business task may have several calls. Scope is resolved before processing.
// None of the examples makes a network request. Revisions and output identities are explicit.
import { columns, project, validType } from './schema.mjs'

export const catalogues = {
  targets: {
    system: 'EMS',
    name: '점검할 지그 선정',
    domain: 'jig',
    source: 'jigs',
    unit: '개',
    what: '지그',
    short: '공장과 사용 횟수, 상태로 대상을 고릅니다.',
    icon: 'filter',
  },
  care: {
    system: 'EMS',
    name: '지그 보전 이력 확인',
    domain: 'jig',
    source: 'jigs',
    via: ['history', 'jig-batch'],
    unit: '개',
    what: '지그',
    short: '지그별 보전 횟수와 최근 보전일을 확인합니다.',
    icon: 'history',
  },
  signals: {
    system: 'EMS',
    name: '긴급 알람 선별',
    domain: 'alarm',
    source: 'alarms',
    unit: '건',
    what: '알람',
    short: '라인과 등급으로 확인할 알람을 고릅니다.',
    icon: 'filter',
  },
  guidance: {
    system: 'EMS',
    name: '설비별 조치 지침 확인',
    domain: 'alarm',
    source: 'alarms',
    via: ['guide'],
    unit: '건',
    what: '알람',
    short: '알람 발생 건마다 조치 방법과 담당 팀을 찾습니다.',
    icon: 'history',
  },
  limits: {
    system: 'APC',
    name: '허용 범위 이탈 판정',
    domain: 'lot',
    source: 'lots',
    unit: '개',
    what: 'LOT',
    short: '각 LOT의 측정값과 레시피 기준을 비교합니다.',
    icon: 'filter',
  },
  follow: {
    system: 'APC',
    name: 'LOT별 후속 조치 확인',
    domain: 'lot',
    source: 'lots',
    via: ['review'],
    unit: '개',
    what: 'LOT',
    short: '선정한 LOT별 조치와 레시피별 이탈 수를 확인합니다.',
    icon: 'history',
  },
  health: {
    system: 'EMS',
    name: '설비 시스템 상태 확인',
    domain: 'health',
    source: 'status',
    unit: '건',
    what: '상태',
    short: '현재 상태, 온도와 가동 가능 여부를 확인합니다.',
    icon: 'query',
  },
}
export const opRef = (a) => a.id + '@' + a.version
export function businessList(system, catalog, definitions = []) {
  const out = Object.entries(catalogues)
    .filter(([, c]) => c.system === system)
    .map(([id, c]) => ({ ...c, id }))
  for (const x of definitions) {
    const a = catalog.find((a) => opRef(a) === x.ref && a.system === system)
    if (a) out.push({ ...x, source: a.id, system, unit: '건', icon: 'query', domain: 'custom' })
  }
  return out
}
export function recommend(job, system) {
  const t = [job.name, job.instructions].join(' ')
  if (/판단|승인|요청서|담당자에게|전달|검토 후|직접|공유|결재|보고서 작성|서명/.test(t)) return ''
  if (system === 'APC') {
    if (/조치|결과|취합|검토|요약/.test(t)) return 'follow'
    if (/LOT|로트|조건|이탈|범위|온도|레시피|공정/i.test(t)) return 'limits'
  } else {
    if (/조치|조치법|대응 방법|지침|대응 팀/.test(t)) return 'guidance'
    if (/알람|알림|경보/.test(t)) return 'signals'
    if (/시스템|가동 상태|서버/.test(t)) return 'health'
    if (/보전|정비|이력|수리/.test(t)) return 'care'
    if (/지그|JIG|점검 대상|사용 횟수/i.test(t)) return 'targets'
  }
  return ''
}
export const possibleSources = (key, previous) => {
  const def = catalogues[key]
  if (!def?.via) return []
  return previous.filter(
    (t) =>
      t.job.kind === 'work' && t.domain === def.domain && !t.problem && !catalogues[t.job.skill]?.via,
  )
}
export const blueprint = (job, def, previous = []) => {
  const t = job.name + ' ' + (job.instructions || '')
  const source = possibleSources(def.id, previous).at(-1)
  const ids = [def.source, ...(def.via || [])]
  const settings = {
    plant: t.match(/[12]공장/)?.[0] || '1공장',
    line: '',
    state: '',
    threshold: t.match(/(\d[\d,]*)\s*회/)?.[1].replaceAll(',', '') || '',
    op: t.includes('미만') ? 'lt' : t.includes('이하') ? 'lte' : t.includes('초과') ? 'gt' : 'gte',
    days: t.match(/(\d+)\s*일/)?.[1] || '90',
    missing: 'include',
    strategy: 'each',
    level: t.match(/([1-4])\s*등급/)?.[1] || '3',
    side: 'both',
    recipe: '',
    display: def.id === 'follow' ? 'recipe' : 'detail',
    omitted: [],
    params: {},
    check: false,
  }
  return {
    ...job,
    kind: 'work',
    source: source?.job.id || '',
    skill: def.id,
    workName: def.name,
    workIcon: def.icon,
    definition: def.domain === 'custom' ? def : undefined,
    workRefs: def.ref ? [def.ref] : ids.map((x) => x + '@1'),
    settings,
    gate: job.gate || '',
    when: job.when || 'some',
  }
}
export const featureOf = (j) => catalogues[j.skill] || j.definition
export const opNames = { gte: '이상', gt: '초과', lte: '이하', lt: '미만', all: '조건 없음' }
export const sideNames = { both: '허용 범위 밖', high: '상한 초과', low: '하한 미만' }
export function summaryFor(j, input) {
  const def = featureOf(j),
    t = j.settings
  if (!def) return '기능을 다시 선택하세요.'
  const src = input ? input.number + '에서 선정한 ' + def.what + ' ' + input.rows.length + def.unit : ''
  const base =
    def.domain === 'jig'
      ? [
          t.plant,
          t.line,
          t.op === 'all' ? '사용 횟수 전체' : '사용 ' + (t.threshold || '…') + '회 ' + opNames[t.op],
          t.state,
        ]
          .filter(Boolean)
          .join(' · ')
      : def.domain === 'alarm'
        ? (t.line || '전체 라인') + ' · ' + t.level + '등급 이상'
        : def.domain === 'lot'
          ? (t.recipe || '전체 레시피') + ' · ' + sideNames[t.side]
          : ''
  switch (j.skill) {
    case 'care':
      return (src || base) + ' · 최근 ' + (t.days || '…') + '일 보전 이력'
    case 'guidance':
      return (src || base) + ' · 건별 조치와 담당 팀'
    case 'follow':
      return (src || base) + ' · LOT별 후속 조치'
    default:
      return base || def.name
  }
}
export function workSentence(s) {
  if (s.problem) return s.problem
  const { job: j, input, rows } = s
  const t = j.settings,
    def = featureOf(j),
    n = rows.length + def.unit
  const src = input ? input.number + ' 작업에서 선정한 ' + def.what + ' ' + n : summaryFor(j, null)
  const suffix =
    t.omitted?.length && s.excluded ? ' 직접 제외한 ' + s.excluded + def.unit + '은 뺐습니다.' : ''
  if (j.skill === 'targets')
    return (
      [t.plant, t.line].filter(Boolean).join(' ') +
      '의 지그 ' +
      s.scanned +
      '개 중 ' +
      (t.op === 'all'
        ? '사용 횟수에 관계없이'
        : '사용 횟수 ' + t.threshold + '회 ' + opNames[t.op] + '인') +
      (t.state ? ' ‘' + t.state + '’ 상태의' : '') +
      ' 지그 ' +
      n +
      '를 선정합니다.' +
      suffix
    )
  if (j.skill === 'signals')
    return (
      (t.line || '전체 라인') +
      '의 알람 ' +
      s.scanned +
      '건 중 ' +
      t.level +
      '등급 이상 ' +
      n +
      '을 선정합니다.' +
      suffix
    )
  if (j.skill === 'limits')
    return (
      (t.recipe || '전체 레시피') +
      '에서 LOT ' +
      s.scanned +
      '개의 측정 온도를 각 기준과 비교해 ' +
      sideNames[t.side] +
      '인 LOT를 찾습니다.' +
      suffix
    )
  if (j.skill === 'care')
    return (
      (input ? src : '선정된 지그 ' + n) +
      '의 최근 ' +
      t.days +
      '일 보전 횟수와 최근 보전일을 확인합니다. 이력이 없으면 ' +
      (t.missing === 'review' ? '담당자 확인을 기다립니다.' : '0건으로 표시합니다.')
    )
  if (j.skill === 'guidance')
    return '알람 ' + n + '의 설비와 알람 코드를 함께 확인합니다. 지침이 없으면 담당자 확인을 기다립니다.'
  if (j.skill === 'follow')
    return '선정된 LOT ' + n + '의 조치 결과를 하나씩 대조하고 레시피별로 정리합니다.'
  if (def.domain === 'custom') {
    return (
      (s.ruleLabel ? s.ruleLabel + ' 조건으로 ' : '') + def.what + ' ' + n + '을 확인합니다.' + suffix
    )
  }
  return def.name + ' 결과 ' + n + '을 확인합니다.'
}
const col = (key, label, type = 'string', role = 'value') => ({ key, label, type, role, enabled: true })
const flag = col('outcome', '확인 상태', 'string', 'state')
const common = {
  jig: [
    col('jig', '지그 ID'),
    col('eq', '설비 ID'),
    col('usage', '사용 횟수', 'number'),
    col('state', '지그 상태'),
    col('plant', '공장'),
    col('line', '라인'),
  ],
  alarm: [
    col('event', '발생 번호'),
    col('eq', '설비 ID'),
    col('code', '알람 코드'),
    col('level', '등급', 'number'),
    col('message', '알람 내용'),
    col('line', '라인'),
  ],
  lot: [
    col('lot', 'LOT ID'),
    col('recipe', '레시피'),
    col('temp', '측정 온도', 'number'),
    col('min', '허용 하한', 'number'),
    col('max', '허용 상한', 'number'),
  ],
}
const ensure = (ok, message) => {
  if (!ok) throw Error(message)
}
const identity = (...parts) => JSON.stringify(parts)
function normalize(domain, r) {
  const v = r.vals
  if (domain === 'jig')
    return {
      jig: v['data[].jigId'],
      eq: v['data[].eqId'],
      plant: v['data[].plant'],
      line: v['data[].line'],
      usage: v['data[].usage'],
      state: v['data[].state'],
    }
  if (domain === 'alarm')
    return {
      event: v['result.equipment[].alarms[].eventId'],
      eq: v['result.equipment[].eqId'],
      line: v['result.equipment[].line'],
      code: v['result.equipment[].alarms[].code'],
      level: v['result.equipment[].alarms[].level'],
      message: v['result.equipment[].alarms[].message'],
    }
  return {
    lot: v['data.lots[].lotId'],
    recipe: v['data.lots[].recipe'],
    temp: v['data.lots[].temp'],
    min: v['data.lots[].limits.min'],
    max: v['data.lots[].limits.max'],
  }
}
function quota(t, domain) {
  if (domain === 'jig') {
    ensure(t.plant, '지그를 확인할 공장을 선택하세요.')
    if (t.op !== 'all')
      ensure(
        /^\d+$/.test(t.threshold) && Number.isSafeInteger(+t.threshold),
        '사용 횟수를 직접 입력하거나 ‘조건 없음’을 선택하세요.',
      )
  }
  if (domain === 'alarm') ensure(['1', '2', '3', '4'].includes(t.level), '확인할 알람 등급을 선택하세요.')
}
function match(v, t, d, compare) {
  if (d === 'jig') {
    if (!v.jig || !v.plant || (v.usage == null && t.op !== 'all') || (t.state && !v.state)) return null
    return (t.op === 'all' || compare(v.usage, t.op, +t.threshold)) && (!t.state || v.state === t.state)
  }
  if (d === 'alarm')
    return !v.event || !v.eq || !v.code || v.level == null ? null : v.level >= Number(t.level)
  if (!v.lot || v.temp == null || v.min == null || v.max == null || v.min > v.max) return null
  return (t.side !== 'high' && v.temp < v.min) || (t.side !== 'low' && v.temp > v.max)
}
const targetOf = (v, d) =>
  d === 'jig' ? identity(d, v.plant, v.jig) : d === 'alarm' ? identity(d, v.event) : identity(d, v.lot)
export const scenarioNames = {
  normal: '기본 데이터',
  reverse: '조회 순서 변경',
  unknown: '이력 조회 범위 불명',
  guidance: '해당 조치 지침 없음',
  repeat: '같은 설비에 알람 재발',
  duplicate: 'LOT 한 건 누락과 중복',
  noLimit: '한 LOT의 허용 상한 누락',
}
export function scenarios(plan) {
  const ids = new Set(
    plan.steps.filter((s) => s.job.kind === 'work').flatMap((s) => [s.job.skill, s.domain]),
  )
  return Object.entries(scenarioNames).filter(
    ([key]) =>
      ({
        normal: true,
        reverse: ids.has('jig'),
        unknown: ids.has('care'),
        guidance: ids.has('guidance'),
        repeat: ids.has('alarm'),
        duplicate: ids.has('follow'),
        noLimit: ids.has('lot'),
      })[key],
  )
}
export function workResult({
  j,
  input,
  catalog,
  fail,
  skip,
  bindings,
  sampleCall,
  requestRows,
  filterRows,
  describe,
  compare,
  valueOf,
  system,
}) {
  const def = featureOf(j),
    t = j.settings,
    mode = bindings.__scenario || 'normal'
  ensure(def && def.system === system, '현재 시스템에서 쓸 수 있는 업무 기능을 선택하세요.')
  const domain = def.domain
  const requests = [],
    pins = j.workRefs.map((k) => catalog.find((a) => a.system === system && opRef(a) === k))
  ensure(
    pins.length && pins.every(Boolean),
    '사용한 도구 버전을 찾지 못했습니다. 기능을 다시 연결하세요.',
  )
  ensure(
    !j.source ||
      (input &&
        input.domain === domain &&
        input.job.kind === 'work' &&
        !catalogues[input.job.skill]?.via),
    '앞에서 선정한 대상을 다시 선택하세요.',
  )
  const cache = new Map()
  function request(api, values = {}, from = [], id = 'base', inputFields = []) {
    ensure(requests.length < 500, '한 작업에 사용 가능한 모의 조회는 500회입니다.')
    if (!cache.has(api)) cache.set(api, project(api))
    const key = identity(j.id, api.id, id)
    const failed = fail.has(key)
    const results =
      failed || skip
        ? []
        : requestRows(api, cache.get(api), values).map((r) => ({
            ...r,
            key: identity(key, r.key),
            request: key,
          }))
    const obj = {
      key,
      name: api.name,
      version: api.version,
      values,
      from,
      results,
      failed,
      url: sampleCall(api, values),
      index: requests.length + 1,
      rawFields: columns(api),
      inputFields,
    }
    if (!skip) requests.push(obj)
    return obj
  }
  const wrap = (fields, rows, extra = {}) => {
    const issues = rows.filter((r) => r.issue).length
    const meta = {
      domain,
      unitName: def.unit,
      what: def.what,
      fields,
      rows,
      issues,
      requests,
      calls: requests.length,
      pins,
      ...extra,
    }
    if (skip) return { ...meta, rows: [], issues: 0, calls: 0, requests: [] }
    return meta
  }
  if (domain === 'custom' || domain === 'health') {
    const a = pins[0],
      values = {}
    for (const f of a.inputs) {
      const supplied = t.params[f.key] ?? f.value
      let value = valueOf(supplied, f.type)
      if (
        f.type === 'array' &&
        value == null &&
        typeof supplied === 'string' &&
        supplied.trim() &&
        !supplied.trim().startsWith('[')
      ) {
        const kind = columns(a).find((c) => c.key === f.match)?.type || 'string'
        value = supplied
          .split(/[,\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => valueOf(s, kind))
        ensure(
          value.length && value.every((v) => v != null && validType(v, kind)),
          f.label + ' 목록을 확인하세요.',
        )
      }
      if (f.type === 'array' && f.required) ensure(value?.length, f.label + ' 목록에 값을 추가하세요.')
      if (!f.required && (supplied === '' || supplied == null)) continue
      ensure(value != null && validType(value, f.type), f.label + ' 값을 확인하세요.')
      values[f.key] = value
    }
    const req = request(a, values)
    const chosen = columns(a).filter((f) => !def.visible || def.visible.includes(f.key))
    const marker = chosen.some((f) => f.key === 'outcome') ? { ...flag, key: '$workflow:flag' } : flag
    ensure(chosen.length, '표시할 항목을 선택하세요.')
    const key = def.identity || chosen[0].key
    const duplicates = new Set(),
      seen = new Set()
    for (const row of req.results) {
      const v = row.vals[key]
      if (seen.has(v)) duplicates.add(v)
      seen.add(v)
    }
    const rows = req.results.map((r) => {
      const value = r.vals[key]
      const issue =
        def.identity && (value == null || value === '' || duplicates.has(value)) ? '식별값 확인' : ''
      return {
        ...r,
        key: identity(j.id, value, r.key),
        target: identity(a.system, a.id, value),
        issue,
        vals: { ...r.vals, [marker.key]: issue || '조회 완료' },
      }
    })
    if (domain === 'health') return wrap([...chosen, marker], rows)
    const ruleLabel = t.filter ? describe(t.filter, chosen) : ''
    const eligible = t.filter
      ? filterRows({ rules: [t.filter], match: 'all', omit: [] }, { fields: chosen, rows }).rows
      : rows
    const selected = eligible.filter((r) => r.issue || !t.omitted.includes(r.target))
    return wrap([...chosen, marker], selected, {
      eligible,
      scanned: rows.length,
      excluded: eligible.length - selected.length,
      ruleLabel,
    })
  }
  let scope,
    eligible = [],
    scanned = 0,
    excluded = 0
  const base = common[domain],
    baseCols = [...base, flag]
  if (input) {
    scope = input.rows
    scanned = scope.length
  } else {
    quota(t, domain)
    const inputs =
      domain === 'jig'
        ? { plant: t.plant, ...(t.line ? { line: t.line } : {}) }
        : domain === 'alarm'
          ? t.line
            ? { line: t.line }
            : {}
          : t.recipe
            ? { recipe: t.recipe }
            : {}
    const source = request(pins[0], inputs)
    if (mode === 'reverse') source.results.reverse()
    if (domain === 'alarm' && mode === 'repeat' && source.results.length) {
      const r = source.results[0]
      source.results.push({
        ...r,
        key: r.key + '-again',
        vals: { ...r.vals, 'result.equipment[].alarms[].eventId': 'EV-NEW' },
      })
    }
    if (domain === 'lot' && mode === 'noLimit' && source.results.length) {
      const row =
        source.results.find((r) => r.vals['data.lots[].lotId'] === 'LOT-102') || source.results[0]
      row.vals = { ...row.vals, 'data.lots[].limits.max': null }
    }
    const raw = source.results.map((r) => normalize(domain, r)),
      keys = raw.map((v) => targetOf(v, domain))
    const seen = new Set(),
      dupes = new Set()
    for (const key of keys) {
      if (seen.has(key)) dupes.add(key)
      seen.add(key)
    }
    scanned = raw.length
    eligible = raw.flatMap((v, i) => {
      const matched = match(v, t, domain, compare)
      const target = keys[i]
      const issue = dupes.has(target) ? '대상 중복' : matched == null ? '기준 미확인' : ''
      if (!matched && !issue) return []
      const key = identity(j.id, target, issue ? i : '')
      return [
        {
          key,
          target,
          issue,
          request: source.key,
          parents: [source.results[i]],
          vals: { ...v, outcome: issue || '선정' },
        },
      ]
    })
    scope = eligible.filter((row) => row.issue || !t.omitted.includes(row.target))
    excluded = eligible.length - scope.length
  }
  const stats = { eligible, excluded, scanned }
  if (!def.via) return wrap(baseCols, scope, stats)
  const ok = scope.filter((row) => !row.issue)
  const byTarget = new Map()
  if (domain === 'jig') {
    ensure(/^[1-9]\d*$/.test(t.days) && +t.days <= 3650, '조회 기간을 1일부터 3,650일 사이로 입력하세요.')
    if (t.strategy === 'batch' && ok.length) {
      const q = request(
        pins[2],
        { jigIds: ok.map((r) => r.vals.jig), days: +t.days },
        ok,
        'batch',
        baseCols,
      )
      for (const r of ok) byTarget.set(r.target, q)
    } else
      for (const r of ok)
        byTarget.set(
          r.target,
          request(pins[1], { jigId: r.vals.jig, days: +t.days }, [r], r.target, baseCols),
        )
  } else if (domain === 'alarm') {
    for (const r of ok) {
      const q = request(pins[1], { eqId: r.vals.eq, code: r.vals.code }, [r], r.target, baseCols)
      if (mode === 'guidance' && r === ok[0]) q.results = []
      byTarget.set(r.target, q)
    }
  } else if (ok.length) {
    const q = request(pins[1], { lotIds: ok.map((r) => r.vals.lot) }, ok, 'batch', baseCols)
    if (mode === 'duplicate' && q.results.length >= 2)
      q.results[q.results.length - 1] = { ...q.results[0], key: q.results[0].key + '-dup' }
    for (const r of ok) byTarget.set(r.target, q)
  }
  const rows = scope.map((r) => {
    const q = byTarget.get(r.target),
      v = r.vals
    const matches = (q?.results || []).filter((e) =>
      domain === 'lot'
        ? e.vals['data[].lotId'] === v.lot
        : domain === 'jig'
          ? e.vals['items[].jigId'] === v.jig
          : e.vals['data[].eqId'] === v.eq && e.vals['data[].code'] === v.code,
    )
    let issue = r.issue || (!q ? '조회 보류' : q.failed ? '조회 실패' : '')
    const result = { ...v }
    if (domain === 'jig') {
      const partial = mode === 'unknown' && ok[0] === r
      if (partial && !issue) issue = '범위 미확인'
      result.count = issue ? null : matches.length
      result.latest = issue
        ? null
        : matches
            .map((x) => x.vals['items[].worked'])
            .sort()
            .at(-1) || null
      result.tasks = issue ? null : [...new Set(matches.map((x) => x.vals['items[].task']))].join(', ')
      if (!issue && !matches.length && t.missing === 'review') issue = '이력 확인 필요'
      result.outcome = issue || (matches.length ? '이력 있음' : '이력 없음')
    } else {
      if (!issue && matches.length !== 1)
        issue = matches.length ? '응답 중복' : domain === 'lot' ? '응답 누락' : '지침 없음'
      if (!issue) {
        const e = matches[0].vals
        if (domain === 'lot') {
          result.step = e['data[].step']
          result.margin = e['data[].margin']
          result.team = e['data[].group']
          if (!result.step || v.recipe !== e['data[].recipe']) issue = '조치 확인 필요'
        } else {
          result.step = e['data[].action']
          result.team = e['data[].team']
          if (!result.step || !result.team) issue = '지침 미확인'
        }
      }
      result.outcome = issue || '조회 완료'
    }
    return {
      key: identity(j.id, r.key),
      target: r.target,
      vals: result,
      issue,
      parents: [r, ...matches],
      request: q?.key,
    }
  })
  const fields =
    domain === 'jig'
      ? [
          base[0],
          base[1],
          col('count', '이력 수', 'number'),
          col('latest', '최근 보전일', 'date'),
          flag,
          ...(t.tasks ? [col('tasks', '보전 유형')] : []),
          base[2],
        ]
      : domain === 'alarm'
        ? [base[0], base[1], base[2], col('step', '조치 지침'), col('team', '담당 팀'), flag, base[3]]
        : [
            base[0],
            base[1],
            col('step', '후속 조치'),
            col('margin', '이탈 폭', 'number'),
            col('team', '담당 팀'),
            flag,
          ]
  return wrap(fields, rows, stats)
}

// Only suggest edits to clearly stated quantities. The author must accept them.
export function alignedName(job) {
  if (job?.kind !== 'work') return ''
  const t = job.settings
  let str = job.name
  if (['targets', 'care'].includes(job.skill) && !job.source && t.op !== 'all' && t.threshold !== '') {
    str = str.replace(/\d[\d,]*\s*회\s*(?:이상|초과|이하|미만)/, t.threshold + '회 ' + opNames[t.op])
  }
  if (job.skill === 'care' && t.days) str = str.replace(/최근\s*\d+\s*일/, '최근 ' + t.days + '일')
  if (['signals', 'guidance'].includes(job.skill) && !job.source)
    str = str.replace(/[1-4]\s*등급\s*이상/, t.level + '등급 이상')
  return str !== job.name ? str : ''
}
